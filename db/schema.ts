import {
  check,
  sqliteTable,
  text,
  integer,
  index,
  uniqueIndex,
  foreignKey,
  primaryKey,
} from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import {
  KLEVE_CAMPAIGN_ID,
  campaignRoleSchema,
  playStateSchema,
  entityTypeSchema,
  knowledgeStateSchema,
  visibilitySchema,
} from "@/domain/types";
export const campaigns = sqliteTable("campaigns", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  createdAt: text("created_at").notNull(),
});
export const members = sqliteTable("members", {
  campaignId: text("campaign_id").notNull().default(KLEVE_CAMPAIGN_ID),
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  name: text("name").notNull(),
  status: text("status").notNull().default("pending"),
  version: integer("version").notNull().default(1),
  createdAt: text("created_at").notNull(),
}, (t) => [
  check("members_version_check", sql`${t.version} >= 1`),
]);
export const platformRoles = sqliteTable("platform_roles", {
  userId: text("user_id").notNull(),
  role: text("role", { enum: ["platform_admin"] }).notNull(),
  status: text("status", { enum: ["active", "revoked"] }).notNull(),
  grantedBy: text("granted_by").notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  version: integer("version").notNull().default(1),
}, (t) => [
  primaryKey({ columns: [t.userId, t.role] }),
  index("idx_platform_roles_status").on(t.role, t.status),
  check("platform_roles_role_check", sql`${t.role} = 'platform_admin'`),
  check("platform_roles_status_check", sql`${t.status} IN ('active', 'revoked')`),
  check("platform_roles_version_check", sql`${t.version} >= 1`),
]);
export const campaignMemberships = sqliteTable("campaign_memberships", {
  campaignId: text("campaign_id").notNull().references(() => campaigns.id),
  userId: text("user_id").notNull().references(() => members.id),
  role: text("role", { enum: campaignRoleSchema.options }).notNull(),
  status: text("status", { enum: ["pending", "active", "blocked"] }).notNull(),
  source: text("source", { enum: ["legacy_backfill", "manual"] }).notNull(),
  grantedBy: text("granted_by"),
  version: integer("version").notNull().default(1),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, (t) => [
  primaryKey({ columns: [t.campaignId, t.userId] }),
  index("idx_campaign_memberships_campaign_status").on(t.campaignId, t.status),
  index("idx_campaign_memberships_user_status").on(t.userId, t.status),
  check("campaign_memberships_role_check", sql`${t.role} IN ('campaign_owner', 'campaign_gm', 'campaign_editor', 'player')`),
  check("campaign_memberships_status_check", sql`${t.status} IN ('pending', 'active', 'blocked')`),
  check("campaign_memberships_source_check", sql`${t.source} IN ('legacy_backfill', 'manual')`),
  check("campaign_memberships_version_check", sql`${t.version} >= 1`),
]);
export const roleAuditEvents = sqliteTable("role_audit_events", {
  id: text("id").primaryKey(),
  actorId: text("actor_id").notNull(),
  actorKind: text("actor_kind", { enum: ["user", "system"] }).notNull(),
  action: text("action").notNull(),
  subjectUserId: text("subject_user_id").notNull(),
  campaignId: text("campaign_id"),
  beforeState: text("before_state").notNull().default("{}"),
  afterState: text("after_state").notNull().default("{}"),
  reason: text("reason").notNull(),
  createdAt: text("created_at").notNull(),
}, (t) => [
  index("idx_role_audit_subject_time").on(t.subjectUserId, t.createdAt),
  index("idx_role_audit_campaign_time").on(t.campaignId, t.createdAt),
  check("role_audit_events_actor_kind_check", sql`${t.actorKind} IN ('user', 'system')`),
  check("role_audit_events_action_check", sql`${t.action} IN ('campaign_membership.backfilled', 'campaign_membership.status_changed', 'platform_admin.bootstrapped')`),
  check("role_audit_events_before_state_check", sql`json_valid(${t.beforeState})`),
  check("role_audit_events_after_state_check", sql`json_valid(${t.afterState})`),
]);
export const records = sqliteTable(
  "records",
  {
    campaignId: text("campaign_id").notNull().default(KLEVE_CAMPAIGN_ID),
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    kind: text("kind").notNull(),
    visibility: text("visibility").notNull().default("private"),
    title: text("title").notNull(),
    body: text("body").notNull().default("{}"),
    gmBody: text("gm_body").notNull().default(""),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    index("idx_records_kind_owner").on(t.kind, t.ownerId),
    index("idx_records_kind_visibility").on(t.kind, t.visibility),
  ],
);
export const files = sqliteTable(
  "files",
  {
    campaignId: text("campaign_id").notNull().default(KLEVE_CAMPAIGN_ID),
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    visibility: text("visibility").notNull().default("private"),
    name: text("name").notNull(),
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    key: text("key").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    index("idx_files_owner").on(t.ownerId),
    uniqueIndex("idx_files_campaign_id").on(t.campaignId, t.id),
  ],
);
export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const recoverySources = sqliteTable("recovery_sources", {
  id: text("id").primaryKey(),
  campaignId: text("campaign_id").notNull().references(() => campaigns.id),
  sha256: text("sha256").notNull(),
  r2Key: text("r2_key"),
  metadata: text("metadata").notNull(),
  createdAt: text("created_at").notNull(),
}, t => [index("idx_recovery_sources_campaign").on(t.campaignId)]);

export const recoveryRecords = sqliteTable("recovery_records", {
  id: text("id").primaryKey(),
  campaignId: text("campaign_id").notNull().references(() => campaigns.id),
  sourceId: text("source_id").notNull().references(() => recoverySources.id),
  // Deleting a world entity does not delete the historical evidence.
  entityId: text("entity_id").references(() => entities.id, {onDelete:"set null"}),
  legacyId: text("legacy_id"),
  title: text("title").notNull(),
  recoveryStatus: text("recovery_status").notNull().default("GM_REVIEW"),
  metadata: text("metadata").notNull(),
  createdAt: text("created_at").notNull(),
}, t => [index("idx_recovery_records_campaign_source").on(t.campaignId,t.sourceId),index("idx_recovery_records_campaign_entity").on(t.campaignId,t.entityId)]);

export const recoveryConflicts = sqliteTable("recovery_conflicts", {
  id: text("id").primaryKey(),
  campaignId: text("campaign_id").notNull().references(() => campaigns.id),
  metadata: text("metadata").notNull(),
  createdAt: text("created_at").notNull(),
}, t=>[index("idx_recovery_conflicts_campaign").on(t.campaignId)]);

export const entities = sqliteTable(
  "entities",
  {
    id: text("id").primaryKey(),
    campaignId: text("campaign_id")
      .notNull()
      .default(KLEVE_CAMPAIGN_ID)
      .references(() => campaigns.id),
    type: text("type", { enum: entityTypeSchema.options }).notNull(),
    canonStatus: text("canon_status", { enum: ["draft", "open", "confirmed", "replaced", "CANON", "WORKING", "RUMOR", "GM_SECRET", "PLAYER_KNOWLEDGE", "SUPERSEDED", "OPEN"] })
      .notNull()
      .default("WORKING"),
    playState: text("play_state", { enum: playStateSchema.options }),
    replacedBy: text("replaced_by"),
    defaultVisibility: text("default_visibility", { enum: ["sl_secret", "player_visible"] }),
    legacyRecordId: text("legacy_record_id").references(() => records.id, {
      onDelete: "cascade",
    }),
    ownerId: text("owner_id").notNull(),
    visibility: text("visibility", { enum: visibilitySchema.options })
      .notNull()
      .default("sl"),
    title: text("title").notNull().default(""),
    content: text("content").notNull().default("{}"),
    gmBody: text("gm_body").notNull().default(""),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("idx_entities_campaign_id").on(t.campaignId, t.id),
    uniqueIndex("idx_entities_legacy").on(t.legacyRecordId),
    index("idx_entities_campaign_type").on(t.campaignId, t.type),
    foreignKey({ columns: [t.replacedBy], foreignColumns: [t.id] }).onDelete("restrict"),
    check("entities_play_state_check", sql`${t.playState} IS NULL OR ${t.playState} IN ('unplayed','played','historical')`),
    check("entities_replaced_by_self_check", sql`${t.replacedBy} IS NULL OR ${t.replacedBy} <> ${t.id}`),
    check("entities_default_visibility_check", sql`${t.defaultVisibility} IS NULL OR ${t.defaultVisibility} IN ('sl_secret','player_visible')`),
  ],
);

export const entityContentBlocks = sqliteTable('entity_content_blocks', {
  id: text('id').primaryKey(),
  campaignId: text('campaign_id').notNull(),
  entityId: text('entity_id').notNull(),
  kind: text('kind').notNull(),
  content: text('content').notNull(),
  visibility: text('visibility', { enum: ['sl_secret', 'player_visible'] }).notNull(),
  position: integer('position').notNull(),
}, t => [
  foreignKey({ columns: [t.campaignId, t.entityId], foreignColumns: [entities.campaignId, entities.id] }).onDelete('cascade'),
  index('idx_entity_content_blocks_order').on(t.campaignId, t.entityId, t.position, t.id),
  check('entity_content_blocks_visibility_check', sql`${t.visibility} IN ('sl_secret','player_visible')`),
  check('entity_content_blocks_position_check', sql`typeof(${t.position}) = 'integer' AND ${t.position} BETWEEN 0 AND 2147483647`),
  check('entity_content_blocks_kind_check', sql`length(trim(${t.kind})) BETWEEN 1 AND 100`),
  check('entity_content_blocks_content_check', sql`length(${t.content}) <= 90000`),
]);

// Derived search rows only. Books and chapters remain RULE entities / content blocks.
export const codexSections = sqliteTable('codex_sections', {
  id: text('id').primaryKey(),
  blockId: text('block_id').notNull().references(() => entityContentBlocks.id, {onDelete:'cascade'}),
  heading: text('heading').notNull(),
  plainText: text('plain_text').notNull(),
  source: text('source').notNull(),
}, t => [index('idx_codex_sections_block').on(t.blockId)]);

export const relationships = sqliteTable(
  "relationships",
  {
    id: text("id").primaryKey(),
    campaignId: text("campaign_id")
      .notNull()
      .default(KLEVE_CAMPAIGN_ID)
      .references(() => campaigns.id),
    sourceId: text("source_id").notNull(),
    targetId: text("target_id").notNull(),
    type: text("type").notNull(),
      note: text("note"),
    visibility: text("visibility", { enum: visibilitySchema.options })
      .notNull()
      .default("sl"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.campaignId, t.sourceId],
      foreignColumns: [entities.campaignId, entities.id],
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.campaignId, t.targetId],
      foreignColumns: [entities.campaignId, entities.id],
    }).onDelete("cascade"),
    index("idx_relationships_campaign_source").on(t.campaignId, t.sourceId),
  ],
);

export const knowledge = sqliteTable(
  "knowledge",
  {
    id: text("id").primaryKey(),
    campaignId: text("campaign_id")
      .notNull()
      .default(KLEVE_CAMPAIGN_ID)
      .references(() => campaigns.id),
    entityId: text("entity_id").notNull(),
    audience: text("audience", { enum: ["public", "group", "player", "character"] }).notNull(),
    subjectId: text("subject_id").notNull(),
    state: text("state", { enum: knowledgeStateSchema.options }).notNull(),
    discoveryState: text("discovery_state"),
    version: integer("version").notNull().default(1),
    grantedBy: text("granted_by").notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.campaignId, t.entityId],
      foreignColumns: [entities.campaignId, entities.id],
    }).onDelete("cascade"),
    uniqueIndex("idx_knowledge_subject").on(
      t.campaignId,
      t.entityId,
      t.audience,
      t.subjectId,
    ),
  ],
);

export const worldEvents = sqliteTable(
  "world_events",
  {
    id: text("id").primaryKey(),
    campaignId: text("campaign_id")
      .notNull()
      .default(KLEVE_CAMPAIGN_ID)
      .references(() => campaigns.id),
    entityId: text("entity_id"),
    actorId: text("actor_id").notNull(),
    type: text("type").notNull(),
    payload: text("payload").notNull().default("{}"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    index("idx_world_events_campaign_time").on(t.campaignId, t.createdAt),
  ],
);

// 1:1 structured extensions of the shared entity identities, never a second world.
export const locationNodes = sqliteTable("location_nodes", {
  entityId: text("entity_id").primaryKey(),
  campaignId: text("campaign_id").notNull().references(() => campaigns.id),
  locationId: text("location_id").notNull(),
  parentId: text("parent_id"),
  level: text("level", {enum:["location","area","room","information"]}).notNull(),
  position: integer("position").notNull().default(0),
  worldState: text("world_state").notNull().default("active"),
  worldVisibility: text("world_visibility").notNull().default("group"),
  worldSubjectId: text("world_subject_id"),
  markers: text("markers").notNull().default("[]"),
  attributes: text("attributes").notNull().default("{}"),
  revision: integer("revision").notNull().default(1),
  updatedAt: text("updated_at").notNull(),
}, t => [
  foreignKey({columns:[t.campaignId,t.entityId],foreignColumns:[entities.campaignId,entities.id]}),
  foreignKey({columns:[t.campaignId,t.locationId],foreignColumns:[entities.campaignId,entities.id]}),
  foreignKey({columns:[t.campaignId,t.parentId],foreignColumns:[entities.campaignId,entities.id]}),
  index("idx_location_nodes_campaign_location").on(t.campaignId,t.locationId),
]);

export const locationActions = sqliteTable("location_actions", {
  id: text("id").primaryKey(),
  campaignId: text("campaign_id").notNull().references(() => campaigns.id),
  locationId: text("location_id").notNull(),
  targetId: text("target_id").notNull(),
  definition: text("definition").notNull(),
  status: text("status").notNull().default("ready"),
  revision: integer("revision").notNull().default(1),
  updatedAt: text("updated_at").notNull(),
},t=>[
  foreignKey({columns:[t.campaignId,t.locationId],foreignColumns:[entities.campaignId,entities.id]}),
  index("idx_location_actions_campaign_location").on(t.campaignId,t.locationId),
]);

// Phase C editorial snapshots remain attached to the existing stable Entity IDs.
// Releases are audience-specific and never mutate location_nodes or entities.
export const entityRevisions = sqliteTable("entity_revisions", {
  id: text("id").primaryKey(),
  campaignId: text("campaign_id").notNull(),
  entityId: text("entity_id").notNull(),
  revisionNo: integer("revision_no").notNull(),
  parentRevisionId: text("parent_revision_id"),
  audienceScope: text("audience_scope", { enum: ["gm", "public", "group", "player"] }).notNull(),
  audienceKey: text("audience_key").notNull(),
  audienceUserId: text("audience_user_id"),
  status: text("status", { enum: ["draft", "in_review", "approved", "rejected", "archived"] }).notNull(),
  baseEntityVersion: integer("base_entity_version").notNull(),
  version: integer("version").notNull().default(1),
  playerPayloadJson: text("player_payload_json").notNull().default("{}"),
  gmSecretJson: text("gm_secret_json").notNull().default("{}"),
  geographyJson: text("geography_json").notNull().default('{"status":"unknown"}'),
  authorId: text("author_id").notNull().references(() => members.id, { onDelete: "restrict" }),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, (t) => [
  foreignKey({ columns: [t.campaignId, t.entityId], foreignColumns: [entities.campaignId, entities.id] }).onDelete("restrict"),
  foreignKey({ columns: [t.parentRevisionId], foreignColumns: [t.id] }).onDelete("restrict"),
  foreignKey({ columns: [t.campaignId, t.audienceUserId], foreignColumns: [campaignMemberships.campaignId, campaignMemberships.userId] }).onDelete("restrict"),
  uniqueIndex("uq_entity_revisions_campaign_entity_no").on(t.campaignId, t.entityId, t.revisionNo),
  uniqueIndex("uq_entity_revisions_campaign_entity_id").on(t.campaignId, t.entityId, t.id),
  uniqueIndex("uq_entity_revisions_audience_ref").on(t.campaignId, t.entityId, t.id, t.audienceScope, t.audienceKey),
  uniqueIndex("uq_entity_revisions_draft_target").on(t.campaignId, t.entityId, t.audienceScope, t.audienceKey).where(sql`${t.status} = 'draft'`),
  index("idx_entity_revisions_entity_status").on(t.campaignId, t.entityId, t.status, t.revisionNo),
  index("idx_entity_revisions_parent").on(t.campaignId, t.entityId, t.parentRevisionId),
  check("entity_revisions_no_check", sql`${t.revisionNo} >= 1`),
  check("entity_revisions_version_check", sql`${t.version} >= 1 AND ${t.baseEntityVersion} >= 1`),
  check("entity_revisions_scope_check", sql`${t.audienceScope} IN ('gm','public','group','player')`),
  check("entity_revisions_status_check", sql`${t.status} IN ('draft','in_review','approved','rejected','archived')`),
  check("entity_revisions_payload_check", sql`json_valid(${t.playerPayloadJson}) AND json_type(${t.playerPayloadJson}) = 'object'`),
  check("entity_revisions_gm_secret_check", sql`json_valid(${t.gmSecretJson}) AND json_type(${t.gmSecretJson}) = 'object'`),
  check("entity_revisions_geo_check", sql`(
    json_valid(${t.geographyJson}) AND json_type(${t.geographyJson}) = 'object' AND
    json_extract(${t.geographyJson}, '$.status') IN ('unknown','exact','approximate') AND
    ((json_extract(${t.geographyJson}, '$.status') = 'unknown' AND json_type(${t.geographyJson}, '$.coordinates') IS NULL) OR
     (json_extract(${t.geographyJson}, '$.status') IN ('exact','approximate') AND
      json_type(${t.geographyJson}, '$.coordinates') = 'array' AND json_array_length(${t.geographyJson}, '$.coordinates') = 2 AND
      json_type(${t.geographyJson}, '$.coordinates[0]') IN ('integer','real') AND json_extract(${t.geographyJson}, '$.coordinates[0]') BETWEEN -180 AND 180 AND
      json_type(${t.geographyJson}, '$.coordinates[1]') IN ('integer','real') AND json_extract(${t.geographyJson}, '$.coordinates[1]') BETWEEN -90 AND 90 AND
      json_type(${t.geographyJson}, '$.source') = 'text' AND length(trim(json_extract(${t.geographyJson}, '$.source'))) BETWEEN 1 AND 300 AND
      json_type(${t.geographyJson}, '$.reviewedAt') = 'text' AND
      (json_type(${t.geographyJson}, '$.reference') IS NULL OR json_type(${t.geographyJson}, '$.reference') = 'text') AND
      (json_extract(${t.geographyJson}, '$.status') = 'exact' OR
       (json_type(${t.geographyJson}, '$.accuracyMeters') = 'integer' AND json_extract(${t.geographyJson}, '$.accuracyMeters') BETWEEN 1 AND 1000000))))
  )`),
  check("entity_revisions_audience_key_check", sql`(
    (${t.audienceScope} = 'gm' AND ${t.audienceKey} = '@gm' AND ${t.audienceUserId} IS NULL) OR
    (${t.audienceScope} = 'public' AND ${t.audienceKey} = '@public' AND ${t.audienceUserId} IS NULL) OR
    (${t.audienceScope} = 'group' AND ${t.audienceKey} = '@group' AND ${t.audienceUserId} IS NULL) OR
    (${t.audienceScope} = 'player' AND ${t.audienceUserId} IS NOT NULL AND ${t.audienceKey} = ${t.audienceUserId})
  )`),
]);

export const entityRevisionReleases = sqliteTable("entity_revision_releases", {
  id: text("id").primaryKey(),
  campaignId: text("campaign_id").notNull(),
  entityId: text("entity_id").notNull(),
  revisionId: text("revision_id"),
  audienceScope: text("audience_scope", { enum: ["public", "group", "player"] }).notNull(),
  audienceKey: text("audience_key").notNull(),
  audienceUserId: text("audience_user_id"),
  releaseVersion: integer("release_version").notNull(),
  transition: text("transition", { enum: ["publish", "revoke", "block"] }).notNull(),
  discoveryGrantState: text("discovery_grant_state"),
  actorId: text("actor_id").notNull().references(() => members.id, { onDelete: "restrict" }),
  reason: text("reason").notNull(),
  createdAt: text("created_at").notNull(),
}, (t) => [
  foreignKey({ columns: [t.campaignId, t.entityId], foreignColumns: [entities.campaignId, entities.id] }).onDelete("restrict"),
  foreignKey({ columns: [t.campaignId, t.entityId, t.revisionId, t.audienceScope, t.audienceKey], foreignColumns: [entityRevisions.campaignId, entityRevisions.entityId, entityRevisions.id, entityRevisions.audienceScope, entityRevisions.audienceKey] }).onDelete("restrict"),
  foreignKey({ columns: [t.campaignId, t.audienceUserId], foreignColumns: [campaignMemberships.campaignId, campaignMemberships.userId] }).onDelete("restrict"),
  uniqueIndex("uq_entity_revision_releases_target_version").on(t.campaignId, t.entityId, t.audienceScope, t.audienceKey, t.releaseVersion),
  index("idx_entity_revision_releases_target").on(t.campaignId, t.entityId, t.audienceScope, t.audienceKey, t.releaseVersion),
  check("entity_revision_releases_version_check", sql`${t.releaseVersion} >= 1`),
  check("entity_revision_releases_transition_check", sql`${t.transition} IN ('publish','revoke','block')`),
  check("entity_revision_releases_scope_check", sql`${t.audienceScope} IN ('public','group','player')`),
  check("entity_revision_releases_reason_check", sql`length(trim(${t.reason})) BETWEEN 1 AND 500`),
  check("entity_revision_releases_discovery_check", sql`${t.discoveryGrantState} IS NULL OR ${t.discoveryGrantState} IN ('rumored','known','visited','investigated')`),
  check("entity_revision_releases_audience_key_check", sql`(
    (${t.audienceScope} = 'public' AND ${t.audienceKey} = '@public' AND ${t.audienceUserId} IS NULL) OR
    (${t.audienceScope} = 'group' AND ${t.audienceKey} = '@group' AND ${t.audienceUserId} IS NULL) OR
    (${t.audienceScope} = 'player' AND ${t.audienceUserId} IS NOT NULL AND ${t.audienceKey} = ${t.audienceUserId})
  )`),
  check("entity_revision_releases_revision_action_check", sql`(${t.transition} = 'publish' AND ${t.revisionId} IS NOT NULL) OR (${t.transition} <> 'publish' AND ${t.revisionId} IS NULL AND ${t.discoveryGrantState} IS NULL)`),
]);

export const entityRevisionMedia = sqliteTable("entity_revision_media", {
  id: text("id").primaryKey(),
  campaignId: text("campaign_id").notNull(),
  entityId: text("entity_id").notNull(),
  revisionId: text("revision_id").notNull(),
  fileId: text("file_id").notNull(),
  audienceScope: text("audience_scope", { enum: ["gm", "public", "group", "player"] }).notNull(),
  audienceKey: text("audience_key").notNull(),
  purpose: text("purpose", { enum: ["hero", "gallery", "handout"] }).notNull(),
  altText: text("alt_text").notNull().default(""),
  position: integer("position").notNull().default(0),
  createdAt: text("created_at").notNull(),
}, (t) => [
  foreignKey({ columns: [t.campaignId, t.entityId, t.revisionId, t.audienceScope, t.audienceKey], foreignColumns: [entityRevisions.campaignId, entityRevisions.entityId, entityRevisions.id, entityRevisions.audienceScope, entityRevisions.audienceKey] }).onDelete("restrict"),
  foreignKey({ columns: [t.campaignId, t.fileId], foreignColumns: [files.campaignId, files.id] }).onDelete("restrict"),
  uniqueIndex("uq_entity_revision_media_file_purpose").on(t.campaignId, t.revisionId, t.fileId, t.purpose),
  index("idx_entity_revision_media_file").on(t.campaignId, t.fileId),
  index("idx_entity_revision_media_revision").on(t.campaignId, t.revisionId, t.position),
  check("entity_revision_media_purpose_check", sql`${t.purpose} IN ('hero','gallery','handout')`),
  check("entity_revision_media_position_check", sql`${t.position} >= 0`),
]);

export const entityRevisionEvents = sqliteTable("entity_revision_events", {
  id: text("id").primaryKey(),
  campaignId: text("campaign_id").notNull(),
  entityId: text("entity_id").notNull(),
  revisionId: text("revision_id").notNull(),
  actorId: text("actor_id").notNull().references(() => members.id, { onDelete: "restrict" }),
  event: text("event", { enum: ["created", "saved", "submitted", "approved", "rejected"] }).notNull(),
  expectedVersion: integer("expected_version").notNull(),
  revisionVersion: integer("revision_version").notNull(),
  reason: text("reason").notNull().default(""),
  createdAt: text("created_at").notNull(),
}, (t) => [
  foreignKey({ columns: [t.campaignId, t.entityId, t.revisionId], foreignColumns: [entityRevisions.campaignId, entityRevisions.entityId, entityRevisions.id] }).onDelete("restrict"),
  uniqueIndex("uq_entity_revision_events_version").on(t.campaignId, t.revisionId, t.revisionVersion),
  index("idx_entity_revision_events_entity_time").on(t.campaignId, t.entityId, t.createdAt),
  check("entity_revision_events_version_check", sql`${t.expectedVersion} >= 0 AND ${t.revisionVersion} >= 1`),
  check("entity_revision_events_reason_check", sql`length(${t.reason}) <= 500`),
]);

// Closed-alpha sign-in is provisioned only through an explicitly reviewed
// identity-to-member crosswalk. Account identity never depends on email equality.
export const authUsers = sqliteTable("auth_users", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  emailNormalized: text("email_normalized").notNull(),
  displayName: text("display_name").notNull(),
  passwordHash: text("password_hash"),
  emailVerifiedAt: text("email_verified_at"),
  status: text("status", { enum: ["active", "blocked"] }).notNull().default("active"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  version: integer("version").notNull().default(1),
}, (t) => [
  uniqueIndex("auth_users_email_normalized_unique").on(t.emailNormalized),
  check("auth_users_status_check", sql`${t.status} IN ('active', 'blocked')`),
  check("auth_users_version_check", sql`${t.version} >= 1`),
]);

export const authIdentities = sqliteTable("auth_identities", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => authUsers.id, { onDelete: "cascade" }),
  provider: text("provider", { enum: ["local", "google", "discord"] }).notNull(),
  providerSubject: text("provider_subject").notNull(),
  providerEmail: text("provider_email"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, (t) => [
  uniqueIndex("auth_identities_provider_subject_unique").on(t.provider, t.providerSubject),
  index("auth_identities_user_idx").on(t.userId),
  check("auth_identities_provider_check", sql`${t.provider} IN ('local', 'google', 'discord')`),
]);

export const authSessions = sqliteTable("auth_sessions", {
  sessionHash: text("session_hash").primaryKey(),
  sessionId: text("session_id"),
  userId: text("user_id").notNull().references(() => authUsers.id, { onDelete: "cascade" }),
  createdAt: text("created_at").notNull(),
  expiresAt: text("expires_at").notNull(),
  lastSeenAt: text("last_seen_at").notNull(),
  revokedAt: text("revoked_at"),
}, (t) => [
  uniqueIndex("auth_sessions_public_id_unique").on(t.sessionId),
  index("auth_sessions_user_idx").on(t.userId),
  index("auth_sessions_expiry_idx").on(t.expiresAt),
]);

export const authRateLimits = sqliteTable("auth_rate_limits", {
  keyHash: text("key_hash").primaryKey(),
  windowStartedAt: text("window_started_at").notNull(),
  attempts: integer("attempts").notNull().default(0),
  blockedUntil: text("blocked_until"),
  updatedAt: text("updated_at").notNull(),
});

export const authMemberLinks = sqliteTable("auth_member_links", {
  authUserId: text("auth_user_id").primaryKey().references(() => authUsers.id, { onDelete: "restrict" }),
  memberId: text("member_id").notNull().references(() => members.id, { onDelete: "restrict" }),
  approvedBy: text("approved_by").notNull(),
  approvalReference: text("approval_reference").notNull(),
  linkedAt: text("linked_at").notNull(),
}, (t) => [
  uniqueIndex("auth_member_links_member_unique").on(t.memberId),
  check("auth_member_links_approved_by_check", sql`length(trim(${t.approvedBy})) BETWEEN 1 AND 200`),
  check("auth_member_links_approval_reference_check", sql`length(trim(${t.approvalReference})) BETWEEN 1 AND 300`),
]);

// Extensions of the existing account identity; no parallel account/member store.
export const authProfiles = sqliteTable("auth_profiles", {
  userId: text("user_id").primaryKey().references(() => authUsers.id, { onDelete: "cascade" }),
  avatarFileId: text("avatar_file_id").references(() => files.id, { onDelete: "set null" }),
  preferences: text("preferences").notNull().default('{"reducedMotion":false,"compactView":false}'),
}, t => [check("auth_profiles_preferences_check", sql`json_valid(${t.preferences})`)]);
export const authAccessGrants = sqliteTable("auth_access_grants", {
  id: text("id").primaryKey(), tokenHash: text("token_hash").notNull(),
  purpose: text("purpose", { enum: ["invite", "reset"] }).notNull(),
  environment: text("environment", { enum: ["local-test", "closed-alpha-production"] }).notNull(),
  email: text("email_normalized").notNull(),
  campaignId: text("campaign_id").references(() => campaigns.id),
  memberId: text("member_id").references(() => members.id),
  targetUserId: text("target_user_id").references(() => authUsers.id),
  issuedBy: text("issued_by").notNull().references(() => authUsers.id),
  approvalReference: text("approval_reference").notNull(),
  createdAt: text("created_at").notNull(), expiresAt: text("expires_at").notNull(),
  consumedAt: text("consumed_at"), consumedBy: text("consumed_by"), revokedAt: text("revoked_at"),
}, t => [
  uniqueIndex("auth_access_grants_token_unique").on(t.tokenHash),
  index("auth_access_grants_campaign_time").on(t.campaignId, t.createdAt),
  check("auth_access_grants_purpose_check", sql`${t.purpose} IN ('invite','reset')`),
  check("auth_access_grants_environment_check", sql`${t.environment} IN ('local-test','closed-alpha-production')`),
  check("auth_access_grants_target_check", sql`(${t.purpose}='invite' AND ${t.campaignId} IS NOT NULL AND ${t.targetUserId} IS NULL) OR (${t.purpose}='reset' AND ${t.targetUserId} IS NOT NULL AND ${t.campaignId} IS NULL AND ${t.memberId} IS NULL)`),
]);
export const authSecurityEvents = sqliteTable("auth_security_events", {
  id: text("id").primaryKey(), actorId: text("actor_id").notNull(),
  subjectUserId: text("subject_user_id"), action: text("action").notNull(),
  metadata: text("metadata").notNull().default("{}"), createdAt: text("created_at").notNull(),
}, t => [
  index("auth_security_events_subject_time").on(t.subjectUserId, t.createdAt),
  check("auth_security_events_metadata_check", sql`json_valid(${t.metadata})`),
]);

// Plattform-Öffnung Phase 1 (05.12.2026): a player asks the operator for SL access; an approval grants the
// platform entitlement to create own campaigns. Both tables are additive; nothing existing reads them.
// Phase 2: e-mail tokens for self-registration and self-service password reset.
// Only the SHA-256 of a token is stored; unverified registrations expire after 24 h.
export const authEmailTokens = sqliteTable("auth_email_tokens", {
  id: text("id").primaryKey(),
  tokenHash: text("token_hash").notNull(),
  purpose: text("purpose", { enum: ["register", "reset"] }).notNull(),
  environment: text("environment").notNull(),
  emailNormalized: text("email_normalized").notNull(),
  displayName: text("display_name"),
  passwordHash: text("password_hash"),
  contribution: text("contribution"),
  motivation: text("motivation"),
  discordName: text("discord_name"),
  targetUserId: text("target_user_id").references(() => authUsers.id, { onDelete: "cascade" }),
  createdAt: text("created_at").notNull(),
  expiresAt: text("expires_at").notNull(),
  consumedAt: text("consumed_at"),
  consumedBy: text("consumed_by"),
  revokedAt: text("revoked_at"),
}, t => [
  uniqueIndex("auth_email_tokens_hash_unique").on(t.tokenHash),
  index("auth_email_tokens_email").on(t.emailNormalized, t.purpose),
  index("auth_email_tokens_expiry").on(t.expiresAt),
  check("auth_email_tokens_purpose_check", sql`${t.purpose} IN ('register', 'reset')`),
  check("auth_email_tokens_shape_check", sql`(${t.purpose} = 'register' AND ${t.displayName} IS NOT NULL AND ${t.passwordHash} IS NOT NULL AND ${t.targetUserId} IS NULL) OR (${t.purpose} = 'reset' AND ${t.targetUserId} IS NOT NULL AND ${t.passwordHash} IS NULL)`),
]);
// Phase 2: sign-up is currently an application to help build ChroniPlay (unpaid, voluntary).
// The operator reviews it and invites the person to a talk in Discord.
export const contributorProfiles = sqliteTable("contributor_profiles", {
  userId: text("user_id").primaryKey().references(() => authUsers.id, { onDelete: "cascade" }),
  contribution: text("contribution").notNull(), // what they bring (skills, experience)
  motivation: text("motivation").notNull(), // what they want to bring into the project
  discordName: text("discord_name").notNull(),
  status: text("status", { enum: ["new", "invited", "declined"] }).notNull().default("new"),
  decidedBy: text("decided_by"),
  decidedAt: text("decided_at"),
  version: integer("version").notNull().default(1),
  createdAt: text("created_at").notNull(),
}, t => [
  check("contributor_profiles_contribution_check", sql`length(trim(${t.contribution})) BETWEEN 20 AND 1000`),
  check("contributor_profiles_motivation_check", sql`length(trim(${t.motivation})) BETWEEN 20 AND 1000`),
  check("contributor_profiles_discord_check", sql`length(${t.discordName}) BETWEEN 2 AND 40`),
  check("contributor_profiles_status_check", sql`${t.status} IN ('new', 'invited', 'declined')`),
  check("contributor_profiles_version_check", sql`${t.version} >= 1`),
  index("contributor_profiles_status").on(t.status, t.createdAt),
]);
export const gmAccessRequests = sqliteTable("gm_access_requests", {
  id: text("id").primaryKey(),
  memberId: text("member_id").notNull().references(() => members.id),
  status: text("status", { enum: ["pending", "approved", "rejected", "withdrawn"] }).notNull(),
  message: text("message").notNull().default(""),
  decisionReason: text("decision_reason"),
  decidedBy: text("decided_by"),
  decidedAt: text("decided_at"),
  version: integer("version").notNull().default(1),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, t => [
  index("gm_access_requests_status_time").on(t.status, t.createdAt),
  index("gm_access_requests_member_time").on(t.memberId, t.createdAt),
  uniqueIndex("gm_access_requests_one_pending").on(t.memberId).where(sql`status = 'pending'`),
  check("gm_access_requests_status_check", sql`${t.status} IN ('pending','approved','rejected','withdrawn')`),
  check("gm_access_requests_message_check", sql`length(${t.message}) <= 1000`),
  check("gm_access_requests_version_check", sql`${t.version} >= 1`),
]);
export const platformEntitlements = sqliteTable("platform_entitlements", {
  memberId: text("member_id").notNull().references(() => members.id),
  entitlement: text("entitlement", { enum: ["campaign_creator"] }).notNull(),
  status: text("status", { enum: ["active", "revoked"] }).notNull(),
  grantedBy: text("granted_by").notNull(),
  requestId: text("request_id").references(() => gmAccessRequests.id),
  reason: text("reason").notNull().default(""),
  version: integer("version").notNull().default(1),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, t => [
  primaryKey({ columns: [t.memberId, t.entitlement] }),
  index("platform_entitlements_status").on(t.entitlement, t.status),
  check("platform_entitlements_entitlement_check", sql`${t.entitlement} IN ('campaign_creator')`),
  check("platform_entitlements_status_check", sql`${t.status} IN ('active','revoked')`),
  check("platform_entitlements_version_check", sql`${t.version} >= 1`),
]);

// Betreiber-Dashboard: a short-lived step-up after re-entering the password, bound to one session.
export const adminElevations = sqliteTable("admin_elevations", {
  sessionId: text("session_id").primaryKey(),
  userId: text("user_id").notNull().references(() => authUsers.id, { onDelete: "cascade" }),
  createdAt: text("created_at").notNull(),
  expiresAt: text("expires_at").notNull(),
}, t => [index("admin_elevations_user").on(t.userId)]);

// Alpha 2.0 (#75): played evenings and the XP settlement receipt.
// The XP themselves stay in the character ledger (records.body.xpLedger); these
// tables only prove which evening was played and what was settled for it.
// No foreign key to `records`: a played evening and its receipt must survive a
// later change or deletion of the session record they came from.
export const playedSessions = sqliteTable("played_sessions", {
  id: text("id").primaryKey(),
  campaignId: text("campaign_id").notNull(),
  sessionRecordId: text("session_record_id").notNull(),
  appointmentId: text("appointment_id"),
  playedOn: text("played_on").notNull(),
  title: text("title").notNull(),
  registeredBy: text("registered_by").notNull(),
  registeredAt: text("registered_at").notNull(),
}, t => [
  uniqueIndex("played_sessions_record_day_unique").on(t.campaignId, t.sessionRecordId, t.playedOn),
  uniqueIndex("played_sessions_appointment_unique").on(t.campaignId, t.appointmentId).where(sql`${t.appointmentId} IS NOT NULL`),
  check("played_sessions_day_check", sql`${t.playedOn} GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'`),
]);
export const xpSettlements = sqliteTable("xp_settlements", {
  id: text("id").primaryKey(),
  campaignId: text("campaign_id").notNull(),
  playedSessionId: text("played_session_id").notNull().references(() => playedSessions.id),
  status: text("status", { enum: ["complete", "partial", "failed"] }).notNull(),
  revision: integer("revision").notNull().default(0),
  createdBy: text("created_by").notNull(),
  createdAt: text("created_at").notNull(),
  updatedBy: text("updated_by").notNull(),
  updatedAt: text("updated_at").notNull(),
}, t => [
  uniqueIndex("xp_settlements_session_unique").on(t.campaignId, t.playedSessionId),
  check("xp_settlements_status_check", sql`${t.status} IN ('complete','partial','failed')`),
]);
export const xpSettlementParticipants = sqliteTable("xp_settlement_participants", {
  settlementId: text("settlement_id").notNull().references(() => xpSettlements.id),
  characterId: text("character_id").notNull(),
  attended: integer("attended").notNull(),
  recordedBy: text("recorded_by").notNull(),
  recordedAt: text("recorded_at").notNull(),
}, t => [
  primaryKey({ columns: [t.settlementId, t.characterId] }),
  check("xp_settlement_participants_attended_check", sql`${t.attended} IN (0,1)`),
]);
export const xpSettlementRewards = sqliteTable("xp_settlement_rewards", {
  settlementId: text("settlement_id").notNull(),
  characterId: text("character_id").notNull(),
  rewardType: text("reward_type", { enum: ["session", "story", "mvp", "sl_exception"] }).notNull(),
  scopeId: text("scope_id").notNull(),
  amount: integer("amount").notNull(),
  reason: text("reason").notNull(),
  status: text("status", { enum: ["pending", "booked", "failed"] }).notNull(),
  ledgerEntryId: text("ledger_entry_id"),
  errorCode: integer("error_code"),
  awardedBy: text("awarded_by").notNull(),
  updatedAt: text("updated_at").notNull(),
  bookedAt: text("booked_at"),
}, t => [
  primaryKey({ columns: [t.settlementId, t.characterId, t.rewardType, t.scopeId] }),
  foreignKey({ columns: [t.settlementId, t.characterId], foreignColumns: [xpSettlementParticipants.settlementId, xpSettlementParticipants.characterId] }),
  check("xp_settlement_rewards_type_check", sql`${t.rewardType} IN ('session','story','mvp','sl_exception')`),
  check("xp_settlement_rewards_status_check", sql`${t.status} IN ('pending','booked','failed')`),
  check("xp_settlement_rewards_amount_check", sql`${t.amount} BETWEEN 1 AND 1000`),
  check("xp_settlement_rewards_booked_check", sql`(${t.status}='booked') = (${t.ledgerEntryId} IS NOT NULL AND ${t.bookedAt} IS NOT NULL)`),
]);

export const engagementLeases = sqliteTable("engagement_leases", {
  campaignId: text("campaign_id").notNull().references(() => campaigns.id, { onDelete: "cascade" }),
  memberId: text("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  ticket: text("ticket").notNull(),
  category: text("category", { enum: ["character", "notebook", "codex", "story", "other"] }).notNull(),
  receivedAt: integer("received_at").notNull(),
  unclaimedNotebookSeconds: integer("unclaimed_notebook_seconds").notNull().default(0),
}, t => [primaryKey({ columns: [t.campaignId, t.memberId] }), index("engagement_lease_retention").on(t.receivedAt)]);

export const engagementDaily = sqliteTable("engagement_daily", {
  campaignId: text("campaign_id").notNull().references(() => campaigns.id, { onDelete: "cascade" }),
  memberId: text("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  day: text("day").notNull(),
  category: text("category", { enum: ["character", "notebook", "codex", "story", "other"] }).notNull(),
  seconds: integer("seconds").notNull(),
}, t => [
  primaryKey({ columns: [t.campaignId, t.memberId, t.day, t.category] }),
  index("engagement_daily_retention").on(t.day),
  check("engagement_daily_seconds_positive", sql`${t.seconds} > 0`),
]);

export const engagementRecipients = sqliteTable("engagement_recipients", {
  campaignId: text("campaign_id").notNull().references(() => campaigns.id, { onDelete: "cascade" }),
  memberId: text("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  intervalId: text("interval_id").notNull().references(() => playedSessions.id, { onDelete: "cascade" }),
  characterId: text("character_id").notNull(),
}, t => [
  primaryKey({ columns: [t.campaignId, t.intervalId, t.memberId] }),
  uniqueIndex("engagement_recipient_character").on(t.campaignId, t.intervalId, t.characterId),
]);

export const engagementVerifiedNotes = sqliteTable("engagement_verified_notes", {
  campaignId: text("campaign_id").notNull().references(() => campaigns.id, { onDelete: "cascade" }),
  memberId: text("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  intervalId: text("interval_id").notNull().references(() => playedSessions.id, { onDelete: "cascade" }),
  day: text("day").notNull(),
  noteId: text("note_id").notNull(),
  highWater: integer("high_water").notNull().default(0),
  seconds: integer("seconds").notNull(),
}, t => [
  primaryKey({ columns: [t.campaignId, t.memberId, t.day, t.noteId] }),
  index("engagement_verified_interval").on(t.campaignId, t.intervalId, t.memberId, t.day),
  index("engagement_verified_retention").on(t.day),
  check("engagement_verified_note_seconds", sql`${t.seconds} BETWEEN 1 AND 900`),
]);

export const favorObligations = sqliteTable("favor_obligations", {
  id: text("id").primaryKey(),
  campaignId: text("campaign_id").notNull().references(() => campaigns.id),
  characterId: text("character_id").notNull(),
  npcId: text("npc_id").notNull(),
  direction: text("direction").notNull(),
  kind: text("kind").notNull(),
  tier: integer("tier"),
  markers: integer("markers").notNull(),
  remaining: integer("remaining").notNull(),
  status: text("status").notNull(),
  visibility: text("visibility").notNull(),
  description: text("description").notNull(),
  terms: text("terms").notNull(),
  dueOn: text("due_on"),
  gmNote: text("gm_note").notNull().default(""),
  legacyKey: text("legacy_key"),
  createdBy: text("created_by").notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  version: integer("version").notNull().default(1),
}, t => [
  index("favor_obligation_pair").on(t.campaignId, t.characterId, t.npcId, t.kind, t.direction, t.status),
  uniqueIndex("favor_obligation_legacy_source").on(t.campaignId, t.createdBy, t.legacyKey).where(sql`${t.legacyKey} IS NOT NULL`),
  check("favor_direction_check", sql`${t.direction} IN ('owes','owed')`),
  check("favor_visibility_check", sql`${t.visibility} IN ('parties','sl')`),
  check("favor_status_check", sql`${t.status} IN ('proposed','confirmed','called','partial','disputed','fulfilled','forgiven','rejected')`),
  check("favor_amount_check", sql`(${t.kind}='debt' AND ${t.markers} BETWEEN 1 AND 20 AND ${t.tier} IS NULL)
    OR (${t.kind}='favor' AND ${t.markers}=0 AND ${t.tier} IS NOT NULL AND ${t.tier} BETWEEN 1 AND 3)
    OR (${t.kind}='trade' AND ${t.markers}=0 AND ${t.tier} IS NULL)`),
  check("favor_remaining_check", sql`${t.remaining} BETWEEN 0 AND ${t.markers}
    AND (${t.status} NOT IN ('fulfilled','forgiven','rejected') OR ${t.remaining}=0)`),
]);

export const favorEvents = sqliteTable("favor_events", {
  id: text("id").primaryKey(),
  obligationId: text("obligation_id").notNull().references(() => favorObligations.id),
  version: integer("version").notNull(),
  actorId: text("actor_id").notNull(),
  action: text("action").notNull(),
  reason: text("reason").notNull(),
  details: text("details").notNull(),
  createdAt: text("created_at").notNull(),
}, t => [uniqueIndex("favor_event_revision").on(t.obligationId, t.version)]);

export const favorCrises = sqliteTable("favor_crises", {
  id: text("id").primaryKey(),
  campaignId: text("campaign_id").notNull().references(() => campaigns.id),
  characterId: text("character_id").notNull(),
  npcId: text("npc_id").notNull(),
  openedAt: text("opened_at").notNull(),
  closedAt: text("closed_at"),
  decision: text("decision"),
  decisionAt: text("decision_at"),
  version: integer("version").notNull().default(1),
}, t => [
  uniqueIndex("favor_one_open_crisis").on(t.campaignId, t.characterId, t.npcId).where(sql`${t.closedAt} IS NULL`),
]);

/** In-app reports (2.5, issue #5): bugs, ideas and general feedback. Private: reporters see their own, only the
 * campaign's GM/owner (operator in the closed alpha) sees all. No secrets or form contents are captured automatically. */
export const feedbackReports = sqliteTable("feedback_reports", {
  id: text("id").primaryKey(),
  campaignId: text("campaign_id").notNull().references(() => campaigns.id),
  reporterId: text("reporter_id").notNull(),
  kind: text("kind").notNull(),
  area: text("area").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  steps: text("steps").notNull().default(""),
  expected: text("expected").notNull().default(""),
  actual: text("actual").notNull().default(""),
  page: text("page").notNull().default(""),
  appVersion: text("app_version").notNull(),
  browser: text("browser").notNull().default(""),
  status: text("status").notNull().default("eingegangen"),
  severity: text("severity"),
  operatorNote: text("operator_note").notNull().default(""),
  reply: text("reply").notNull().default(""),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  version: integer("version").notNull().default(1),
}, t => [
  index("feedback_reports_reporter").on(t.campaignId, t.reporterId, t.createdAt),
  index("feedback_reports_status").on(t.campaignId, t.status, t.createdAt),
  check("feedback_reports_kind", sql`${t.kind} IN ('fehler','idee','allgemein')`),
  check("feedback_reports_status_values", sql`${t.status} IN ('eingegangen','in_pruefung','erledigt','abgelehnt')`),
]);

/** Spielpause (personal mini games at the table): solve times. Private: a member reads only their own rows.
 * No link to characters, XP or table state. */
export const spielpauseResults = sqliteTable("spielpause_results", {
  id: text("id").primaryKey(),
  campaignId: text("campaign_id").notNull().references(() => campaigns.id),
  memberId: text("member_id").notNull(),
  game: text("game").notNull(),
  timeMs: integer("time_ms").notNull(),
  moves: integer("moves").notNull(),
  createdAt: text("created_at").notNull(),
}, t => [
  index("spielpause_results_best").on(t.campaignId, t.memberId, t.game, t.timeMs),
  index("spielpause_results_recent").on(t.campaignId, t.memberId, t.createdAt),
  check("spielpause_results_game", sql`${t.game} IN ('rubik')`),
  check("spielpause_results_values", sql`${t.timeMs} > 0 AND ${t.moves} > 0`),
]);

export const commerceAccounts = sqliteTable('commerce_accounts', {
  id:text('id').primaryKey(),campaignId:text('campaign_id').notNull(),characterId:text('character_id').notNull(),ownerId:text('owner_id').notNull().references(()=>members.id),
  currency:text('currency').notNull().default('EUR'),balanceMinor:integer('balance_minor').notNull().default(0),version:integer('version').notNull().default(1),createdAt:text('created_at').notNull(),updatedAt:text('updated_at').notNull(),
},t=>[
  uniqueIndex('commerce_account_character').on(t.campaignId,t.characterId),
  foreignKey({columns:[t.campaignId,t.characterId],foreignColumns:[entities.campaignId,entities.id]}),
  check('commerce_account_currency',sql`${t.currency}='EUR'`),
  check('commerce_account_balance',sql`typeof(${t.balanceMinor})='integer' AND ${t.balanceMinor} BETWEEN 0 AND 9000000000000`),
  check('commerce_account_version',sql`${t.version}>=1`),
]);
export const commerceMerchants = sqliteTable('commerce_merchants', {
  id:text('id').primaryKey(),campaignId:text('campaign_id').notNull().references(()=>campaigns.id),ownerId:text('owner_id').notNull().references(()=>members.id),name:text('name').notNull(),role:text('role').notNull(),description:text('description').notNull(),gmNotes:text('gm_notes').notNull().default(''),
  status:text('status').notNull().default('draft'),buybackBasisPoints:integer('buyback_basis_points').notNull().default(0),version:integer('version').notNull().default(1),createdAt:text('created_at').notNull(),updatedAt:text('updated_at').notNull(),
},t=>[
  uniqueIndex('commerce_merchant_campaign').on(t.campaignId,t.id),
  check('commerce_merchant_status',sql`${t.status} IN ('draft','active','archived')`),
  check('commerce_merchant_buyback',sql`${t.buybackBasisPoints} BETWEEN 0 AND 10000`),
  check('commerce_merchant_version',sql`${t.version}>=1`),
]);
export const commerceStock = sqliteTable('commerce_stock', {
  id:text('id').primaryKey(),campaignId:text('campaign_id').notNull(),merchantId:text('merchant_id').notNull(),catalogItemId:text('catalog_item_id').notNull(),unitPriceMinor:integer('unit_price_minor'),quantity:integer('quantity').notNull().default(0),status:text('status').notNull().default('draft'),version:integer('version').notNull().default(1),createdAt:text('created_at').notNull(),updatedAt:text('updated_at').notNull(),
},t=>[
  uniqueIndex('commerce_stock_catalog_item').on(t.campaignId,t.merchantId,t.catalogItemId),
  foreignKey({columns:[t.campaignId,t.merchantId],foreignColumns:[commerceMerchants.campaignId,commerceMerchants.id]}),
  index('idx_commerce_stock_merchant').on(t.campaignId,t.merchantId,t.status),
  check('commerce_stock_price',sql`${t.unitPriceMinor} IS NULL OR (typeof(${t.unitPriceMinor})='integer' AND ${t.unitPriceMinor} BETWEEN 1 AND 9000000000000)`),
  check('commerce_stock_quantity',sql`typeof(${t.quantity})='integer' AND ${t.quantity} BETWEEN 0 AND 1000000`),
  check('commerce_stock_status',sql`${t.status} IN ('draft','active','archived')`),
  check('commerce_stock_version',sql`${t.version}>=1`),
]);
export const commerceReceipts = sqliteTable('commerce_receipts', {
  id:text('id').primaryKey(),campaignId:text('campaign_id').notNull().references(()=>campaigns.id),actorId:text('actor_id').notNull().references(()=>members.id),clientRequestId:text('client_request_id').notNull(),requestHash:text('request_hash').notNull(),operationId:text('operation_id').notNull(),kind:text('kind').notNull(),body:text('body').notNull(),integrity:integer('integrity').notNull().default(1),createdAt:text('created_at').notNull(),
},t=>[
  uniqueIndex('commerce_request_once').on(t.campaignId,t.actorId,t.clientRequestId),index('idx_commerce_receipts_actor').on(t.campaignId,t.actorId,t.createdAt),index('idx_commerce_receipts_character').on(t.campaignId,sql`json_extract(${t.body},'$.characterId')`,t.createdAt),
  check('commerce_receipt_kind',sql`${t.kind} IN ('purchase','sale','adjustment','trade','merchant','stock')`),check('commerce_receipt_json',sql`json_valid(${t.body})`),check('commerce_receipt_integrity',sql`${t.integrity}=1`),
]);

export const commerceTrades=sqliteTable('commerce_trades',{
 id:text('id').primaryKey(),campaignId:text('campaign_id').notNull(),sellerId:text('seller_id').notNull().references(()=>members.id),recipientId:text('recipient_id').notNull().references(()=>members.id),sellerCharacterId:text('seller_character_id').notNull(),rootItemId:text('root_item_id').notNull(),clientRequestId:text('client_request_id').notNull(),requestHash:text('request_hash').notNull(),integrity:integer('integrity').notNull().default(1),priceMinor:integer('price_minor').notNull(),status:text('status').notNull().default('offered'),version:integer('version').notNull().default(1),expiresAt:text('expires_at').notNull(),createdAt:text('created_at').notNull(),updatedAt:text('updated_at').notNull(),acceptedCharacterId:text('accepted_character_id'),operationId:text('operation_id').notNull(),
},t=>[
 uniqueIndex('commerce_trade_campaign').on(t.campaignId,t.id),uniqueIndex('commerce_trade_request').on(t.campaignId,t.sellerId,t.clientRequestId),check('trade_integrity',sql`${t.integrity}=1`),
 foreignKey({columns:[t.campaignId,t.sellerCharacterId],foreignColumns:[entities.campaignId,entities.id]}),
 foreignKey({columns:[t.campaignId,t.rootItemId],foreignColumns:[entities.campaignId,entities.id]}),
 foreignKey({columns:[t.campaignId,t.acceptedCharacterId],foreignColumns:[entities.campaignId,entities.id]}),
 index('idx_trade_participants').on(t.campaignId,t.recipientId,t.sellerId,t.status,t.expiresAt),
 check('trade_different_participants',sql`${t.sellerId}<>${t.recipientId}`),check('trade_price',sql`typeof(${t.priceMinor})='integer' AND ${t.priceMinor} BETWEEN 0 AND 9000000000000`),check('trade_status',sql`${t.status} IN ('offered','accepted','rejected','cancelled')`),check('trade_revision',sql`${t.version}>=1`),
]);
export const commerceTradeItems=sqliteTable('commerce_trade_items',{
 campaignId:text('campaign_id').notNull(),tradeId:text('trade_id').notNull(),itemId:text('item_id').notNull(),expectedRevision:integer('expected_revision').notNull(),quantity:integer('quantity').notNull(),sourceQuantity:integer('source_quantity').notNull(),sourceBody:text('source_body').notNull(),preview:text('preview').notNull(),
},t=>[
 primaryKey({columns:[t.tradeId,t.itemId]}),foreignKey({columns:[t.campaignId,t.tradeId],foreignColumns:[commerceTrades.campaignId,commerceTrades.id]}),foreignKey({columns:[t.campaignId,t.itemId],foreignColumns:[entities.campaignId,entities.id]}),index('idx_trade_reserved_items').on(t.campaignId,t.itemId,t.tradeId),
 check('trade_item_revision',sql`${t.expectedRevision}>=1`),check('trade_item_quantity',sql`typeof(${t.quantity})='integer' AND ${t.quantity} BETWEEN 1 AND 100000`),check('trade_item_source_quantity',sql`typeof(${t.sourceQuantity})='integer' AND ${t.sourceQuantity} BETWEEN ${t.quantity} AND 100000`),check('trade_item_source_json',sql`json_valid(${t.sourceBody})`),check('trade_item_preview_json',sql`json_valid(${t.preview})`),
]);
export const inventoryMediaGrants=sqliteTable('inventory_media_grants',{
 campaignId:text('campaign_id').notNull(),itemId:text('item_id').notNull(),fileId:text('file_id').notNull(),ownerId:text('owner_id').notNull().references(()=>members.id),tradeId:text('trade_id').notNull(),createdAt:text('created_at').notNull(),
},t=>[
 primaryKey({columns:[t.campaignId,t.itemId,t.fileId,t.ownerId]}),foreignKey({columns:[t.campaignId,t.itemId],foreignColumns:[entities.campaignId,entities.id]}),foreignKey({columns:[t.campaignId,t.fileId],foreignColumns:[files.campaignId,files.id]}),foreignKey({columns:[t.campaignId,t.tradeId],foreignColumns:[commerceTrades.campaignId,commerceTrades.id]}),
]);

export const commercePurchaseCancellations=sqliteTable('commerce_purchase_cancellations',{
 campaignId:text('campaign_id').notNull().references(()=>campaigns.id),actorId:text('actor_id').notNull().references(()=>members.id),clientRequestId:text('client_request_id').notNull(),requestHash:text('request_hash').notNull(),createdAt:text('created_at').notNull(),
},t=>[primaryKey({columns:[t.campaignId,t.actorId,t.clientRequestId]})]);

export const inventoryOperations=sqliteTable('inventory_operations',{
 id:text('id').primaryKey(),campaignId:text('campaign_id').notNull().references(()=>campaigns.id),actorId:text('actor_id').notNull().references(()=>members.id),clientRequestId:text('client_request_id').notNull(),requestHash:text('request_hash').notNull(),operationId:text('operation_id').notNull(),kind:text('kind').notNull(),characterId:text('character_id').notNull(),itemId:text('item_id').notNull(),body:text('body').notNull(),integrity:integer('integrity').notNull().default(1),createdAt:text('created_at').notNull(),
},t=>[uniqueIndex('inventory_operation_request').on(t.campaignId,t.actorId,t.clientRequestId),index('idx_inventory_operations_item').on(t.campaignId,t.itemId,t.createdAt),index('idx_inventory_operations_actor').on(t.campaignId,t.actorId,t.createdAt),foreignKey({columns:[t.campaignId,t.characterId],foreignColumns:[entities.campaignId,entities.id]}),foreignKey({columns:[t.campaignId,t.itemId],foreignColumns:[entities.campaignId,entities.id]}),check('inventory_operation_kind',sql`${t.kind}='consumption'`),check('inventory_operation_body',sql`json_valid(${t.body})`),check('inventory_operation_integrity',sql`${t.integrity}=1`)]);
