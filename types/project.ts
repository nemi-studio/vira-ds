// Canonical client-side Project shape. Matches the /api/projects full-doc payload
// (route returns NextResponse.json on the full Mongoose document, no .select/.lean).
// userId is included for fidelity to the API; it's an ownership field — client
// code typically shouldn't depend on it (auth flows through Clerk, ownership is
// enforced server-side), but the type reflects the data as it exists.
export interface Project {
  _id: string;
  userId: string;
  name: string;
  description?: string;
  isDefault: boolean;
  monitoredUrl: string;
  scheduleEnabled: boolean;
  scheduleFrequency: "daily" | "weekly";
  lastAuditedAt?: string;
  orgId?: string;
  createdAt: string;
  updatedAt: string;
}
