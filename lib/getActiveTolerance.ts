import { connectToDB } from "@/lib/mongoose";
import ProjectTolerance from "@/models/ProjectTolerance";
import BrandContext from "@/models/BrandContext";

export const DEFAULT_TOLERANCES: Record<string, number> = {
  Colors: 0, Typography: 0, Size: 5, Spacing: 10, Radius: 10, Motion: 20, Other: 0,
};

export interface ActiveToleranceResult {
  tolerances: Record<string, number>;
  activeContextName: string | null;
}

export async function getActiveTolerance(
  projectId: string,
  userId: string
): Promise<ActiveToleranceResult> {
  await connectToDB();

  const [toleranceDoc, now] = [
    await ProjectTolerance.findOne({ projectId, userId }).lean(),
    new Date(),
  ];

  const base: Record<string, number> = { ...DEFAULT_TOLERANCES };
  if (toleranceDoc) {
    const cats = (toleranceDoc as any).categories;
    for (const key of Object.keys(DEFAULT_TOLERANCES)) {
      if (cats[key] !== undefined && cats[key] !== null) {
        base[key] = cats[key];
      }
    }
  }

  const context = await BrandContext.findOne({
    projectId,
    active: true,
    startDate: { $lte: now },
    endDate:   { $gte: now },
  }).lean();

  if (!context) {
    return { tolerances: base, activeContextName: null };
  }

  const merged = { ...base };
  const ctxTolerances = (context as any).tolerances ?? {};
  for (const key of Object.keys(DEFAULT_TOLERANCES)) {
    const v = ctxTolerances[key];
    if (v !== null && v !== undefined) {
      merged[key] = v;
    }
  }

  return { tolerances: merged, activeContextName: (context as any).name };
}
