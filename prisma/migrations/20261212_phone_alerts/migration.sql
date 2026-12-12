-- Booking alerts on the owner's phone: the phones that turned them on, and the
-- key pair that signs the alerts. Only adds tables; nothing existing changes.
CREATE TABLE IF NOT EXISTS "PhoneSubscription" (
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PhoneSubscription_pkey" PRIMARY KEY ("endpoint"),
    CONSTRAINT "PhoneSubscription_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "AdminUser"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "PhoneSubscription_adminId_idx" ON "PhoneSubscription"("adminId");

CREATE TABLE IF NOT EXISTS "PushKey" (
    "id" TEXT NOT NULL,
    "publicKey" TEXT NOT NULL,
    "privateKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PushKey_pkey" PRIMARY KEY ("id")
);
