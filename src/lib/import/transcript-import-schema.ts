import { z } from "zod";

const confidence = z.number().min(0).max(1);

export const importRecordKindSchema = z.enum([
  "action",
  "decision",
  "concept",
  "tree_tracking",
  "capital_tracking",
  "member_feedback",
]);

export const importActionSchema = z.object({
  clientKey: z.string(),
  kind: z.literal("action").optional(),
  title: z.string().min(1),
  owner: z.string().nullable(),
  priority: z.enum(["High", "Medium", "Low"]),
  category: z.string().nullable(),
  due_date: z.string().nullable(),
  hole_or_area: z.string().nullable(),
  board_relevance: z.boolean(),
  notes: z.string().nullable(),
  source_excerpt: z.string().nullable(),
  confidence: confidence,
});

export const importConceptSchema = z.object({
  clientKey: z.string(),
  kind: z.literal("concept").optional(),
  title: z.string().min(1),
  hole_or_area: z.string().nullable(),
  notes: z.string().nullable(),
  source_excerpt: z.string().nullable(),
  confidence: confidence,
});

export const importTreeTrackingSchema = z.object({
  clientKey: z.string(),
  kind: z.literal("tree_tracking").optional(),
  title: z.string().min(1),
  hole_or_area: z.string().nullable(),
  rationale: z.string().nullable(),
  source_excerpt: z.string().nullable(),
  confidence: confidence,
});

export const importCapitalTrackingSchema = z.object({
  clientKey: z.string(),
  kind: z.literal("capital_tracking").optional(),
  title: z.string().min(1),
  item_type: z.string().nullable(),
  estimated_cost: z.number().nullable(),
  source_excerpt: z.string().nullable(),
  confidence: confidence,
});

export const importMemberFeedbackSchema = z.object({
  clientKey: z.string(),
  kind: z.literal("member_feedback").optional(),
  topic: z.string().min(1),
  feedback_text: z.string().nullable(),
  source_excerpt: z.string().nullable(),
  confidence: confidence,
});

export const importDecisionSchema = z.object({
  clientKey: z.string(),
  kind: z.literal("decision").optional(),
  title: z.string().min(1),
  decision_date: z.string().nullable(),
  category: z.string().nullable(),
  rationale: z.string().nullable(),
  source_excerpt: z.string().nullable(),
  governance_section_slug: z.string().nullable(),
  confidence: confidence,
});

export const importTopicSchema = z.object({
  clientKey: z.string(),
  topic_label: z.string().min(1),
  category: z.string().nullable(),
  hole_number: z.number().nullable(),
  board_relevant: z.boolean(),
  source_excerpt: z.string().nullable(),
  confidence: confidence,
});

export const importMentionSchema = z.object({
  clientKey: z.string(),
  mention_label: z.string().min(1),
  entity_type: z.string().nullable(),
  source_excerpt: z.string().nullable(),
  board_relevant: z.boolean(),
  confidence: confidence,
});

export const importPersonSchema = z.object({
  clientKey: z.string(),
  name_as_written: z.string().min(1),
  inferred_role: z.string().nullable(),
  source_excerpt: z.string().nullable(),
  confidence: confidence,
});

export const importGovernanceSnippetSchema = z.object({
  clientKey: z.string(),
  slug: z.string().min(1),
  title: z.string().min(1),
  body_append: z.string().nullable(),
  source_excerpt: z.string().nullable(),
  confidence: confidence,
});

export const transcriptImportResultSchema = z.object({
  sourceSummary: z.string(),
  meetingSummary: z.string(),
  meetingDecisions: z.string(),
  actionItems: z.array(importActionSchema).max(12),
  planConcepts: z.array(importConceptSchema).max(25),
  treeTracking: z.array(importTreeTrackingSchema).max(8),
  capitalTracking: z.array(importCapitalTrackingSchema).max(8),
  memberFeedback: z.array(importMemberFeedbackSchema).max(10),
  institutionalDecisions: z.array(importDecisionSchema).max(12),
  meetingTopics: z.array(importTopicSchema).max(20),
  discussionMentions: z.array(importMentionSchema).max(25),
  detectedPeople: z.array(importPersonSchema).max(15),
  governanceSnippets: z.array(importGovernanceSnippetSchema).max(5),
  followUpsNeedingReview: z.array(z.string()).max(10),
});

export type TranscriptImportResult = z.infer<typeof transcriptImportResultSchema>;
