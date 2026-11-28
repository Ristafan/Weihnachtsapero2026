import type { ReactNode } from "react";

/** Mobile page shell: dvh height, safe-area padding, centered column. */
export function Screen({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <main
      className={`mx-auto flex min-h-dvh w-full max-w-md flex-col gap-5 px-4 ${className}`}
      style={{
        paddingTop: "max(1.25rem, env(safe-area-inset-top))",
        paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))",
      }}
    >
      {children}
    </main>
  );
}

export function Title({ children }: { children: ReactNode }) {
  return <h1 className="text-[2rem] font-extrabold leading-[1.05] tracking-tight text-cream">{children}</h1>;
}

/** Brand mark: small gift + wordmark, used at the top of entry screens. */
export function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <img src="/icon.svg" alt="" className="h-9 w-9 rounded-lg" />
      <span className="font-display text-lg font-bold leading-none tracking-tight">
        Die <span className="text-gold">Weihnachts</span>familien
      </span>
    </div>
  );
}
