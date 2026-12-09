-- SEC-12: purging an admin's account must not delete the moderation audit trail.
ALTER TABLE "moderation_action" DROP CONSTRAINT "moderation_action_adminId_fkey";
ALTER TABLE "moderation_action" ALTER COLUMN "adminId" DROP NOT NULL;
ALTER TABLE "moderation_action" ADD CONSTRAINT "moderation_action_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
