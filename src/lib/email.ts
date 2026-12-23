import { Resend } from "resend";
import { prisma } from '@/lib/prisma';
import { renderTemplate, plainSubject, appendToEmail } from '@/lib/html';

function getResend() {
    return new Resend(process.env.RESEND_API_KEY || 're_placeholder');
}

export async function sendEmail({
    to,
    subject,
    body,
    templateName,
    variables,
    bookingId,
    fallbackSubject,
    fallbackHtml,
    appendHtml,
    idempotencyKey,
}: {
    to: string;
    subject?: string;
    body?: string;
    templateName?: string;
    variables?: Record<string, string | number | undefined>;
    bookingId?: string;
    /** Used when templateName is provided but not found in DB */
    fallbackSubject?: string;
    /** Used when templateName is provided but not found in DB */
    fallbackHtml?: string;
    /** Trusted HTML added to the end of every version of this email (template or fallback). */
    appendHtml?: string;
    /** Retrying with the same key within 24 hours does not send a second copy. */
    idempotencyKey?: string;
}) {
    let html = body || '';
    let finalSubject = subject || '';

    if (templateName) {
        const template = await prisma.emailTemplate.findUnique({ where: { name: templateName } });
        if (template) {
            // Values are escaped: a guest's name must not become markup.
            html = renderTemplate(template.body, variables || {}, 'html');
            finalSubject = renderTemplate(template.subject, variables || {}, 'subject');
        } else if (fallbackSubject && fallbackHtml) {
            // DB template not seeded yet — use inline fallback
            console.warn(`[email] Template '${templateName}' not found — using fallback`);
            html = fallbackHtml;
            finalSubject = fallbackSubject;
        } else {
            throw new Error(`Email template '${templateName}' not found and no fallback provided`);
        }
    }

    if (!html || !finalSubject) {
        throw new Error("Email must have content (body or template) and subject");
    }
    finalSubject = plainSubject(finalSubject);
    if (appendHtml) html = appendToEmail(html, appendHtml);

    // Send from verified domain; replies go to owner's personal inbox
    const from = process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev';
    const replyTo = process.env.RESEND_REPLY_TO || undefined;

    const response = await getResend().emails.send({
        from,
        to,
        replyTo: replyTo,
        subject: finalSubject,
        html,
    }, idempotencyKey ? { idempotencyKey } : undefined);

    if (response.error) {
        throw new Error(response.error.message);
    }

    // Log the successful email
    await prisma.emailLog.create({
        data: {
            to,
            subject: finalSubject,
            body: html,
            template: templateName,
            bookingId
        }
    });

    return { success: true, id: response.data?.id };
}
