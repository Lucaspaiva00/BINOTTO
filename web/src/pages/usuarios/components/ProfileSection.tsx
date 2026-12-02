import type { ReactNode } from "react";

type Props = { title: string; children: ReactNode };

export default function ProfileSection({ title, children }: Props) {
  return (
    <section className="min-w-0 space-y-4 rounded-md border border-border p-3 sm:p-4">
      <h3 className="border-b border-border pb-2 text-base font-semibold">{title}</h3>
      {children}
    </section>
  );
}
