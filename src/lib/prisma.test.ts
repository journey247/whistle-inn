import { describe, expect, it } from 'vitest';
import { strictSsl } from './prisma';

describe('strictSsl', () => {
    it('keeps certificate checking for Neon-style URLs', () => {
        expect(strictSsl('postgresql://u:p@h/db?sslmode=require&channel_binding=require'))
            .toBe('postgresql://u:p@h/db?sslmode=verify-full&channel_binding=require');
        expect(strictSsl('postgresql://u:p@h/db?a=1&sslmode=require')).toBe('postgresql://u:p@h/db?a=1&sslmode=verify-full');
    });
    it('leaves URLs without sslmode, or with stronger/disabled modes, alone', () => {
        for (const url of ['postgresql://u:p@localhost:5432/db', 'postgresql://h/db?sslmode=verify-full', 'postgresql://h/db?sslmode=disable']) {
            expect(strictSsl(url)).toBe(url);
        }
    });
});
