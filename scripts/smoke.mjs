// Live check of /api/review against the four samples. Uses real Groq quota.
// Usage: npm run smoke [-- http://localhost:3000]
const base = process.argv[2] ?? "http://localhost:3000";
const samples = {
  "Case 1": "Build a modern website quickly",
  "Case 2": "Hey, need a simple landing page with a booking form for my salon ASAP. Make it look clean and mobile-friendly. Let's launch next week if possible.",
  "Case 3": "We want to revamp our coaching institute site before admissions open. Need course pages, student testimonials, and WhatsApp inquiry button. Keep the UI fresh and user-friendly.",
  "Case 4": "Need a booking form for my salon. Don't include a blog or newsletter.",
};
let failed = false;
for (const [name, text] of Object.entries(samples)) {
  const res = await fetch(`${base}/api/review`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-bypass-cache": "1" },
    body: JSON.stringify({ text }),
  });
  const { items, telemetry } = await res.json();
  const problems = [];
  if (res.status !== 200) problems.push(`HTTP ${res.status}`);
  if (telemetry?.engine !== "openai/gpt-oss-120b") problems.push(`answered by ${telemetry?.engine}, not the first model`);
  for (const i of items ?? []) {
    if (i.status !== "Missing" && (!i.span || text.slice(...i.span) !== i.sourceQuote)) problems.push(`unquoted ${i.status}: ${i.label}`);
  }
  if (name === "Case 4") {
    for (const word of ["blog", "newsletter"]) {
      const item = items.find((i) => i.sourceQuote?.toLowerCase().includes(word));
      if (item?.status !== "Unclear" || !item.exclusionFlag) problems.push(`${word} is not flagged as an exclusion`);
    }
  }
  failed ||= problems.length > 0;
  console.log(`${problems.length ? "FAIL" : "ok  "} ${name}`, JSON.stringify(telemetry), problems.join("; "));
  for (const i of items ?? []) console.log(`       ${i.status.padEnd(9)} ${i.dimension.padEnd(16)} ${i.sourceQuote ?? "-"}${i.exclusionFlag ? "  [exclusion]" : ""}`);
}
process.exitCode = failed ? 1 : 0;
