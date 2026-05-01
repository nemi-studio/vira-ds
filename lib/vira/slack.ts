export interface AuditNotificationPayload {
  webhookUrl: string;
  projectName: string;
  score: number;
  totalChecks: number;
  violations: Array<{ rule: string; message: string; category?: string }>;
  consoleUrl: string;
}

function scoreEmoji(score: number): string {
  if (score >= 80) return "🟢";
  if (score >= 50) return "🟡";
  return "🔴";
}

export async function sendAuditNotification(payload: AuditNotificationPayload): Promise<void> {
  const { webhookUrl, projectName, score, totalChecks, violations, consoleUrl } = payload;

  const top3 = violations.slice(0, 3);
  const violationLines = top3.map(v => `• *${v.rule}*: ${v.message}`).join("\n");
  const remainingCount = violations.length - top3.length;

  const blocks = [
    {
      type: "header",
      text: {
        type: "plain_text",
        text: `Vira Brand Audit — ${projectName}`,
        emoji: true,
      },
    },
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: `${scoreEmoji(score)} *Compliance score: ${score}%*\n${violations.length} violation${violations.length !== 1 ? "s" : ""} found across ${totalChecks} checks`,
      },
    },
    ...(top3.length > 0
      ? [
          {
            type: "section",
            text: {
              type: "mrkdwn",
              text: `*Top violations:*\n${violationLines}${remainingCount > 0 ? `\n_...and ${remainingCount} more_` : ""}`,
            },
          },
        ]
      : []),
    {
      type: "actions",
      elements: [
        {
          type: "button",
          text: { type: "plain_text", text: "View in Vira", emoji: true },
          url: consoleUrl,
          style: score < 50 ? "danger" : "primary",
        },
      ],
    },
    {
      type: "context",
      elements: [
        {
          type: "mrkdwn",
          text: `Automated audit by Vira · ${new Date().toUTCString()}`,
        },
      ],
    },
  ];

  const res = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ blocks }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Slack webhook failed (${res.status}): ${body}`);
  }
}
