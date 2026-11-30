import OficinaSupportTab from "./OficinaSupportTab";
import UserDeleteAction from "./UserDeleteAction";

type Props = { userId: number };

export default function OficinaSettingsTab({ userId }: Props) {
  return <div className="space-y-8">
    <UserDeleteAction userId={userId} />
    <section className="border-t border-border pt-6">
      <h2 className="font-semibold text-lg mb-4">Suporte</h2>
      <OficinaSupportTab userId={userId} />
    </section>
  </div>;
}
