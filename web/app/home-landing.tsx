import Link from "next/link";

const features = [
  { label: "Review", title: "Pull requests", description: "Discuss changes and request an AI review with a summary and comments tied to the diff." },
  { label: "Collaborate", title: "Team chat", description: "See who shares your projects and keep repository conversations in project channels." },
  { label: "Explore", title: "Codebase Q&A", description: "Ask how a project works and follow the cited files back to the source." },
];

const steps = [
  { title: "Connect Forgejo", description: "Link your Forgejo account using the same verified email." },
  { title: "Open a project", description: "Link a repository you can access or open a shared project." },
  { title: "Work with your team", description: "Find teammates, review changes, and ask questions about the code." },
];

export default function HomeLanding() {
  return (
    <main className="mx-auto w-full max-w-6xl px-5 pb-14 pt-8 sm:px-8 sm:pb-20 sm:pt-12">
      <div className="relative isolate grid gap-8 overflow-hidden rounded-3xl border border-line bg-panel p-6 sm:p-10 lg:grid-cols-[1.2fr_1fr] lg:items-center lg:gap-12 lg:p-12">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_right,#8eb8f221,transparent_65%)]" />
        <div>
          <p className="font-mono text-xs font-medium uppercase tracking-widest text-accent">Built for Forgejo projects</p>
          <h1 className="mt-5 max-w-xl text-4xl font-semibold leading-[1.05] tracking-tight text-balance sm:text-5xl lg:text-6xl">
            Your team&apos;s work, alongside the code.
          </h1>
          <p className="mt-5 max-w-lg text-base leading-relaxed text-muted sm:text-lg">
            Bring your Forgejo repositories into Gitka. See who you work with, review pull requests, and get answers grounded in your codebase.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/register" className="button button-primary">Create an account</Link>
            <Link href="/login" className="button">Log in</Link>
          </div>
        </div>

        <section aria-labelledby="getting-started" className="rounded-2xl border border-line bg-background/85 p-5 sm:p-6">
          <h2 id="getting-started" className="border-b border-line pb-4 text-lg font-semibold">Get started</h2>
          <ol className="mt-5 space-y-5">
            {steps.map((step, index) => (
              <li key={step.title} className="flex gap-3.5">
                <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-md border border-accent/25 bg-accent/10 font-mono text-xs text-accent">{index + 1}</span>
                <div>
                  <p className="font-medium">{step.title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-muted">{step.description}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <section aria-labelledby="features" className="mt-10 sm:mt-12">
        <h2 id="features" className="text-2xl font-semibold tracking-tight">What you can do in Gitka</h2>
        <ul className="mt-4 grid gap-3 md:grid-cols-3">
          {features.map((feature) => (
            <li key={feature.title} className="rounded-xl border border-line border-t-accent/55 bg-panel p-5 sm:p-6">
              <p className="font-mono text-xs font-medium uppercase tracking-wider text-accent">{feature.label}</p>
              <h3 className="mt-3 text-lg font-semibold">{feature.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{feature.description}</p>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
