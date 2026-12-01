export const settingsSections = [
  { id: "overview", label: "Overview", icon: "solar:widget-2-linear" },
  { id: "earnings", label: "Earnings", icon: "solar:wallet-money-linear" },
  { id: "agency", label: "Company", icon: "solar:buildings-2-linear" },
  { id: "verification", label: "Identity verification", icon: "solar:user-id-linear" },
  { id: "security", label: "Password & security", icon: "solar:shield-keyhole-linear" },
  { id: "notifications", label: "Notifications", icon: "solar:bell-linear" },
] as const;

export type SettingsSectionId = (typeof settingsSections)[number]["id"];
