import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";

export function DetailSection({
  title,
  fields,
}: {
  title: string;
  fields: [string, unknown][];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="text-sm space-y-1">
          {fields.map(([label, value]) => (
            <div key={label} className="flex justify-between border-b border-slate-100 py-1.5 last:border-0">
              <dt className="text-slate-500">{label}</dt>
              <dd className="text-slate-900 text-right max-w-[60%] truncate">
                {value == null || value === "" ? "—" : String(value)}
              </dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
