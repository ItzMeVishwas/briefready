export const DIMENSION_IDS = [
  "deliverables",
  "features",
  "content",
  "timeline",
  "responsibilities",
  "constraints",
  "done",
] as const;

export type DimensionId = (typeof DIMENSION_IDS)[number];

export const DIMENSIONS: ReadonlyArray<{
  id: DimensionId;
  label: string;
  hint: string;
}> = [
  { id: "deliverables", label: "Deliverables / Pages", hint: "What gets built and handed over" },
  { id: "features", label: "Features", hint: "What people can do with it" },
  { id: "content", label: "Content & Assets", hint: "Text, photos, logos and other material" },
  { id: "timeline", label: "Timeline / Dates", hint: "Launch date and deadlines" },
  { id: "responsibilities", label: "Responsibilities", hint: "Who supplies, approves or runs what" },
  { id: "constraints", label: "Constraints / Limits", hint: "Budget, platform and hard limits" },
  { id: "done", label: "Definition of Done", hint: "How everyone knows it is finished" },
];

export const TO_BE_CONFIRMED = "To be confirmed";
export const MAX_INPUT_CHARS = 6000;
