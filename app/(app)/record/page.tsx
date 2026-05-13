import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";

export default async function RecordPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  return (
    <div style={{ padding: "24px" }}>
      <h1 style={{
        fontFamily: "var(--font-sans)",
        fontSize: "24px",
        fontWeight: 500,
        color: "var(--ui-text-1)",
      }}>
        Record
      </h1>
      <p style={{
        fontFamily: "var(--font-serif)",
        fontSize: "15px",
        color: "var(--ui-text-2)",
        marginTop: "8px",
      }}>
        Coming soon.
      </p>
    </div>
  );
}
