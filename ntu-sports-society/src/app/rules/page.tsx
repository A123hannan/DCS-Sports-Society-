import { Card } from "@/components/ui/Card";
import { getPortalRulesAsync } from "@/lib/portal-data";

export const revalidate = 300;

export default async function RulesPage() {
  const rules = await getPortalRulesAsync();

  return (
    <div className="mx-auto w-full max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <header className="max-w-3xl">
        <h1 className="font-display text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">
          Tournament rules
        </h1>
        <p className="mt-3 text-base leading-relaxed text-muted">
          Official rules and sport-specific guidance will be published here when
          confirmed by the society.
        </p>
      </header>

      {rules.length === 0 ? (
        <Card>
          <p className="text-sm text-muted">No rules have been published yet.</p>
        </Card>
      ) : (
        <div className="space-y-6">
          {rules.map((rule) => (
            <Card key={rule.id}>
              <p className="text-xs font-bold uppercase tracking-wider text-muted">
                {rule.category}
              </p>
              <h2 className="mt-2 font-display text-xl font-bold text-ink">
                {rule.title}
              </h2>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-muted">
                {rule.content}
              </p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}