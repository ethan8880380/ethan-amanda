import Link from "next/link";
import { redirect } from "next/navigation";
import { Mail, Printer, UserCheck, Users } from "lucide-react";
import { logoutFromPlan } from "@/app/plan/actions";
import { isPlanningAuthenticated } from "@/lib/planning-auth";
import { daysUntilWedding } from "@/lib/planning-presets";

const nav = [
  { href: "/plan/guests", label: "Guests", icon: Users },
  { href: "/plan/invites", label: "Invites", icon: Mail },
  { href: "/plan/coming", label: "Coming", icon: UserCheck },
  { href: "/plan/prints", label: "Prints", icon: Printer },
];

export async function PlanShell({
  children,
  title,
  active,
  wide,
  bare,
}: {
  children: React.ReactNode;
  title?: string;
  active?: string;
  wide?: boolean;
  bare?: boolean;
}) {
  const authed = await isPlanningAuthenticated();
  if (!authed) redirect("/plan/login");

  const days = daysUntilWedding();
  const countdown =
    days > 1
      ? `${days} days to go`
      : days === 1
        ? "Tomorrow"
        : days === 0
          ? "Wedding day"
          : `${Math.abs(days)} days ago`;

  return (
    <div className="min-h-screen bg-[#f3f3f3] text-[#141414]">
      {/* Scrolls away on phones; sticky on wider screens where Prints pins panels under it. */}
      <header className="no-print z-30 border-b border-[#e4e4e4] bg-[#f3f3f3]/95 backdrop-blur-xl md:sticky md:top-0">
        <div
          className={`mx-auto flex h-12 items-center justify-between px-5 ${bare || wide ? "max-w-6xl" : "max-w-2xl"}`}
        >
          <p className="text-sm text-[#5c5c5c]">{countdown}</p>
          <form action={logoutFromPlan}>
            <button
              type="submit"
              className="-mr-2 h-10 px-2 text-sm text-[#5c5c5c]"
            >
              Sign out
            </button>
          </form>
        </div>
      </header>

      {bare ? (
        children
      ) : (
        <main
          className={`mx-auto w-full px-5 pb-32 pt-5 ${wide ? "max-w-6xl" : "max-w-2xl"}`}
        >
          <h1 className="text-[2rem] font-medium leading-none tracking-tight">
            {title}
          </h1>
          <div className="mt-6">{children}</div>
        </main>
      )}

      <nav
        aria-label="Plan sections"
        className="no-print pointer-events-none fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(env(safe-area-inset-bottom),0.75rem)]"
      >
        <ul className="pointer-events-auto mx-auto grid max-w-sm grid-cols-4 gap-1 rounded-[1.75rem] bg-[#141414] p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.22)]">
          {nav.map((item) => {
            const isActive = active === item.href;
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-[1.25rem] transition-colors ${
                    isActive
                      ? "bg-blood text-[#fff]"
                      : "text-[#a3a3a3] active:bg-[#262626]"
                  }`}
                >
                  <Icon
                    className="size-[22px]"
                    strokeWidth={isActive ? 2.1 : 1.75}
                    aria-hidden
                  />
                  <span
                    className={`text-xs leading-none ${isActive ? "font-semibold" : ""}`}
                  >
                    {item.label}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
