-- CreateIndex
CREATE INDEX "collection_artworkAssetId_idx" ON "collection"("artworkAssetId");

-- CreateIndex
CREATE INDEX "collection_track_addedById_addedAt_idx" ON "collection_track"("addedById", "addedAt");

-- CreateIndex
CREATE INDEX "media_asset_status_expiresAt_idx" ON "media_asset"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "message_senderId_idx" ON "message"("senderId");

-- CreateIndex
CREATE INDEX "notification_recipientId_actorId_type_idx" ON "notification"("recipientId", "actorId", "type");

-- CreateIndex
CREATE INDEX "notification_actorId_idx" ON "notification"("actorId");

-- CreateIndex
CREATE INDEX "notification_trackId_idx" ON "notification"("trackId");

-- CreateIndex
CREATE INDEX "notification_collectionId_idx" ON "notification"("collectionId");

-- CreateIndex
CREATE INDEX "notification_commentId_idx" ON "notification"("commentId");

-- CreateIndex
CREATE INDEX "page_view_userId_idx" ON "page_view"("userId");

-- CreateIndex
CREATE INDEX "play_event_collectionId_idx" ON "play_event"("collectionId");

-- CreateIndex
CREATE INDEX "track_audioAssetId_idx" ON "track"("audioAssetId");

-- CreateIndex
CREATE INDEX "track_artworkAssetId_idx" ON "track"("artworkAssetId");

-- CreateIndex
CREATE INDEX "track_genre_playCount_id_idx" ON "track"("genre", "playCount" DESC, "id");

-- CreateIndex
CREATE INDEX "user_avatarAssetId_idx" ON "user"("avatarAssetId");

-- CreateIndex
CREATE INDEX "user_bannerAssetId_idx" ON "user"("bannerAssetId");

-- CreateIndex
CREATE INDEX "spotlight_item_trackId_idx" ON "spotlight_item"("trackId");

-- CreateIndex
CREATE INDEX "spotlight_item_collectionId_idx" ON "spotlight_item"("collectionId");

-- CreateIndex
CREATE INDEX "report_resolvedById_idx" ON "report"("resolvedById");

-- CreateIndex
CREATE INDEX "moderation_action_adminId_idx" ON "moderation_action"("adminId");

-- Indexes Prisma cannot express (CODE_REVIEW DB-02, DB-03).
-- Retention prune of play events: cheap on append-only data.
CREATE INDEX IF NOT EXISTS "play_event_created_brin" ON "play_event" USING BRIN ("createdAt");
-- Daily digest candidates.
CREATE INDEX IF NOT EXISTS "notification_digest_idx" ON "notification" ("createdAt") WHERE "readAt" IS NULL AND "emailedAt" IS NULL;
