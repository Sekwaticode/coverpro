/** Profile strength out of 100, plus what's still missing. Shared by the sidebar and profile editor. */
export const getProfileStrength = (input: {
  hasImage: boolean;
  personalFields: unknown[];
  professionalFields: unknown[];
  skills: number;
  languages: number;
  portfolios: number;
  identityVerified: boolean;
}) => {
  const share = (fields: unknown[]) =>
    fields.length ? fields.filter(Boolean).length / fields.length : 0;

  // Weights add up to 100.
  const strength =
    (input.hasImage ? 10 : 0) +
    (input.identityVerified ? 10 : 0) +
    share(input.personalFields) * 15 +
    share(input.professionalFields) * 30 +
    Math.min(input.skills / 10, 1) * 10 +
    Math.min(input.languages / 3, 1) * 10 +
    Math.min(input.portfolios / 3, 1) * 15;

  const suggestions = [
    !input.identityVerified && "Verify your ID (Settings → Identity verification).",
    !input.hasImage && "Add a real profile photo.",
    input.personalFields.some((field) => !field) && "Complete your personal details.",
    input.professionalFields.some((field) => !field) && "Complete every professional field.",
    input.skills < 10 && `Add ${10 - input.skills} more skills.`,
    input.languages < 3 && `Add ${3 - input.languages} more languages.`,
    input.portfolios < 3 && `Add ${3 - input.portfolios} more portfolio projects.`,
  ].filter(Boolean) as string[];

  return { strength: Number(strength.toFixed(2)), suggestions };
};
