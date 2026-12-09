
ALTER TABLE "Appointments" ADD COLUMN     "doctorAccountId" TEXT;

ALTER TABLE "Service" ADD COLUMN     "doctorAccountId" TEXT;

CREATE TABLE "DoctorAccount" (
    "id" TEXT NOT NULL,
    "matricula" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "sessionVersion" INTEGER NOT NULL DEFAULT 0,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DoctorAccount_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DoctorAvailability" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "time" TEXT NOT NULL,
    "doctorAccountId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DoctorAvailability_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DoctorAuditLog" (
    "id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "targetId" TEXT,
    "userId" TEXT NOT NULL,
    "doctorAccountId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DoctorAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DoctorAccount_matricula_key" ON "DoctorAccount"("matricula");
CREATE INDEX "DoctorAccount_userId_idx" ON "DoctorAccount"("userId");
CREATE UNIQUE INDEX "DoctorAvailability_doctorAccountId_date_time_key" ON "DoctorAvailability"("doctorAccountId", "date", "time");

-- CreateIndex
CREATE INDEX "DoctorAuditLog_userId_createdAt_idx" ON "DoctorAuditLog"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Appointments_doctorAccountId_AppointmentDate_idx" ON "Appointments"("doctorAccountId", "AppointmentDate");

-- CreateIndex
CREATE UNIQUE INDEX "Service_doctorAccountId_name_key" ON "Service"("doctorAccountId", "name");

-- AddForeignKey
ALTER TABLE "Appointments" ADD CONSTRAINT "Appointments_doctorAccountId_fkey" FOREIGN KEY ("doctorAccountId") REFERENCES "DoctorAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Service" ADD CONSTRAINT "Service_doctorAccountId_fkey" FOREIGN KEY ("doctorAccountId") REFERENCES "DoctorAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DoctorAccount" ADD CONSTRAINT "DoctorAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DoctorAvailability" ADD CONSTRAINT "DoctorAvailability_doctorAccountId_fkey" FOREIGN KEY ("doctorAccountId") REFERENCES "DoctorAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DoctorAuditLog" ADD CONSTRAINT "DoctorAuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DoctorAuditLog" ADD CONSTRAINT "DoctorAuditLog_doctorAccountId_fkey" FOREIGN KEY ("doctorAccountId") REFERENCES "DoctorAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
