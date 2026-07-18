/**
 * Frozen RealDoor challenge configuration. These values are immutable for the
 * hackathon simulation dated 2026-07-18. Do NOT read newer values at runtime.
 */
export const CHALLENGE = {
  challengeName: "RealDoor Application-Readiness Copilot",
  challengeDate: "2026-07-18",
  program: "LIHTC Application Readiness",
  thresholdType: "60% AMI frozen challenge threshold",
  thresholdRuleYear: 2026,
  thresholdEffectiveDate: "2026-05-01",
  thresholdGeography: "Boston-Cambridge-Quincy, MA-NH HMFA",
  propertyDatasetCBSA: "14460",
  propertyDatasetGeography:
    "Boston-Cambridge-Newton, MA-NH Metropolitan Statistical Area",
  medianFamilyIncome: 164600,
  thresholdSourcePage: 130,
  thresholdSourceUrl:
    "https://www.huduser.gov/portal/datasets/mtsp.html#year2026",
  documentCurrentnessDays: 60,
  documentCurrentnessCutoff: "2026-05-19",
  packStatus:
    "DRAFT — organizer approval required before external distribution",
} as const;

export type ChallengeConfiguration = typeof CHALLENGE;

/** Frozen FY 2026 MTSP thresholds for Boston-Cambridge-Quincy HMFA. */
export const MTSP_2026: Record<
  number,
  { size: number; ami60: number; ami50: number }
> = {
  1: { size: 1, ami60: 72000, ami50: 60000 },
  2: { size: 2, ami60: 82320, ami50: 68600 },
  3: { size: 3, ami60: 92580, ami50: 77150 },
  4: { size: 4, ami60: 102840, ami50: 85700 },
  5: { size: 5, ami60: 111120, ami50: 92600 },
  6: { size: 6, ami60: 119340, ami50: 99450 },
  7: { size: 7, ami60: 127560, ami50: 106300 },
  8: { size: 8, ami60: 135780, ami50: 113150 },
};

export const FEATURES = {
  discoverProperties: true,
  developerMode: true,
  reconciliationToleranceCents: 100,
} as const;
