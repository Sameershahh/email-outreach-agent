import { Sidebar } from "@/components/sidebar/sidebar";
import { PageFade } from "@/components/ui/PageFade";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#06080f] text-slate-100 relative">
      {/* Ambient background */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden -z-10">
        <div className="absolute -top-40 -left-40 w-[36rem] h-[36rem] rounded-full bg-blue-600/15 blur-[120px] animate-aurora" />
        <div
          className="absolute top-1/3 -right-40 w-[32rem] h-[32rem] rounded-full bg-violet-600/15 blur-[120px] animate-aurora"
          style={{ animationDelay: "-7s" }}
        />
        <div
          className="absolute bottom-0 left-1/3 w-[28rem] h-[28rem] rounded-full bg-cyan-500/10 blur-[120px] animate-aurora"
          style={{ animationDelay: "-3.5s" }}
        />
        <div className="absolute inset-0 bg-grid" />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#06080f]" />
      </div>

      <Sidebar />
      <main className="lg:ml-64 min-h-screen">
        <PageFade>
          <div className="p-4 sm:p-6 lg:p-8 pt-16 lg:pt-8">{children}</div>
        </PageFade>
      </main>
    </div>
  );
}