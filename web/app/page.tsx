import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { pool } from "@/lib/db";
import { visibleForgejoProjects } from "@/lib/forgejo-access";
import { forgejoHomeUrl, forgejoRepoUrl } from "@/lib/forgejo-links";
import { getCurrentUser, getSessionUser } from "@/lib/session";
import HomeLanding from "./home-landing";

type Project = { id: string; name: string; forgejo_repo: string; role: "owner" | "member" };
type Teammate = { id: string; display_name: string; project_ids: string[] };
type Review = {
  id: number;
  project_id: string;
  project_name: string;
  pr_number: number;
  status: "pending" | "done" | "failed";
  created_at: Date;
};

const reviewLabels: Record<Review["status"], string> = {
  pending: "In progress",
  done: "Complete",
  failed: "Failed",
};

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });
const TEAMMATES_PER_PAGE = 6;

function teammatesPageHref(page: number) {
  return page === 1 ? "/#teammates" : `/?teammatesPage=${page}#teammates`;
}

function Avatar({ name }: { name: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0]).join("").toUpperCase();
  return (
    <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full border border-accent/25 bg-accent/10 text-xs font-semibold text-accent">
      {initials || "?"}
    </span>
  );
}

function Projects({ projects }: { projects: Project[] }) {
  return (
    <section aria-labelledby="projects-heading" className="min-w-0">
      <h2 id="projects-heading" className="text-xl font-semibold tracking-tight">Your projects</h2>
      <p className="mt-1 text-sm text-muted">Repositories you can open in Gitka.</p>
      {projects.length === 0 ? (
        <div className="mt-4 rounded-xl border border-line bg-panel p-5">
          <h3 className="font-semibold">Start with a repository</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted">Link a Forgejo repository or ask a project owner to add you to a shared project.</p>
          <Link href="/projects" className="button button-primary mt-4">Link a repository</Link>
        </div>
      ) : (
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {projects.map((project) => {
            const href = `/projects/${project.id}`;
            const repoUrl = forgejoRepoUrl(project.forgejo_repo);
            return (
              <li key={project.id} className="flex min-w-0 flex-col rounded-xl border border-line bg-panel p-5">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="min-w-0 font-semibold wrap-anywhere">
                    <Link href={href} className="text-accent hover:underline">{project.name}</Link>
                  </h3>
                  <span className="shrink-0 rounded-full border border-line px-2 py-0.5 text-xs capitalize text-muted">{project.role}</span>
                </div>
                <p className="mt-2 flex-1 font-mono text-xs text-muted wrap-anywhere">{project.forgejo_repo}</p>
                <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-line pt-3 text-sm">
                  <Link href={`${href}/pulls`} className="text-accent hover:underline">Pull requests</Link>
                  <Link href={`${href}/chat`} className="text-accent hover:underline">Team chat</Link>
                  <Link href={`${href}/qa`} className="text-accent hover:underline">Q&amp;A</Link>
                  {repoUrl && <a href={repoUrl} className="text-accent hover:underline">Forgejo</a>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Teammates({ teammates, projects, requestedPage }: { teammates: Teammate[]; projects: Project[]; requestedPage: string | string[] | undefined }) {
  const names = new Map(projects.map((project) => [project.id, project.name]));
  const pageCount = Math.max(1, Math.ceil(teammates.length / TEAMMATES_PER_PAGE));
  const pageNumber = typeof requestedPage === "string" && /^\d+$/.test(requestedPage) ? Number(requestedPage) : 1;
  const page = Math.min(pageCount, Math.max(1, pageNumber));
  const start = (page - 1) * TEAMMATES_PER_PAGE;
  const visibleTeammates = teammates.slice(start, start + TEAMMATES_PER_PAGE);

  return (
    <section id="teammates" aria-labelledby="teammates-heading" className="min-w-0 scroll-mt-24 rounded-xl border border-line bg-panel p-5">
      <h2 id="teammates-heading" className="text-xl font-semibold tracking-tight">Teammates</h2>
      <p className="mt-1 text-sm text-muted">People who share your projects.</p>
      {teammates.length === 0 ? (
        <p className="mt-4 border-t border-line pt-4 text-sm leading-relaxed text-muted">No teammates yet. Project owners can add people from their project&apos;s Members section.</p>
      ) : (
        <ul className="mt-4 divide-y divide-line border-t border-line">
          {visibleTeammates.map((teammate) => (
            <li key={teammate.id} className="flex items-start gap-3 py-3 last:pb-0">
              <Avatar name={teammate.display_name} />
              <div className="min-w-0">
                <p className="text-sm font-semibold wrap-anywhere">{teammate.display_name}</p>
                <ul aria-label={`Projects shared with ${teammate.display_name}`} className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                  {teammate.project_ids.map((id) => (
                    <li key={id} className="min-w-0 text-xs leading-relaxed">
                      <Link href={`/projects/${id}#project-members`} className="text-accent wrap-anywhere hover:underline">{names.get(id)}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ul>
      )}
      {pageCount > 1 && (
        <nav aria-label="Teammate pages" className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-sm">
          <p className="text-xs tabular-nums text-muted" aria-live="polite">{start + 1}–{start + visibleTeammates.length} of {teammates.length}</p>
          <div className="flex flex-wrap gap-2">
            {page > 1 ? (
              <Link href={teammatesPageHref(page - 1)} className="button px-3" rel="prev" aria-label="Previous teammates page">Previous</Link>
            ) : <button type="button" className="button px-3" disabled>Previous</button>}
            {page < pageCount ? (
              <Link href={teammatesPageHref(page + 1)} className="button px-3" rel="next" aria-label="Next teammates page">Next</Link>
            ) : <button type="button" className="button px-3" disabled>Next</button>}
          </div>
        </nav>
      )}
    </section>
  );
}

function RecentReviews({ reviews }: { reviews: Review[] }) {
  return (
    <section aria-labelledby="reviews-heading" className="min-w-0">
      <h2 id="reviews-heading" className="text-xl font-semibold tracking-tight">Recent reviews</h2>
      <p className="mt-1 text-sm text-muted">Latest AI reviews across your projects.</p>
      {reviews.length === 0 ? (
        <p className="mt-4 rounded-xl border border-line bg-panel p-5 text-sm leading-relaxed text-muted">No reviews yet. Open a project’s pull requests to start a review.</p>
      ) : (
        <ul className="mt-4 divide-y divide-line rounded-xl border border-line bg-panel">
          {reviews.map((review) => (
            <li key={review.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-4">
              <div className="min-w-0">
                <Link href={`/projects/${review.project_id}/pulls/${review.pr_number}`} className="text-sm font-medium text-accent wrap-anywhere hover:underline">{review.project_name} · Pull request #{review.pr_number}</Link>
                <p className="mt-1 text-xs text-muted"><time dateTime={review.created_at.toISOString()}>{dateFormat.format(review.created_at)}</time></p>
              </div>
              <span className={`rounded-full border border-line px-2.5 py-1 text-xs ${review.status === "failed" ? "text-danger" : "text-muted"}`}>{reviewLabels[review.status]}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

async function HomeContent({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const user = await getCurrentUser();
  if (!user) {
    if (await getSessionUser()) redirect("/connect-forgejo");
    return <HomeLanding />;
  }

  const { rows: memberProjects } = await pool.query<Project>(
    `SELECT p.id, p.name, p.forgejo_repo, pm.role
       FROM projects p JOIN project_members pm ON pm.project_id = p.id
      WHERE pm.user_id = $1 ORDER BY p.created_at DESC, p.id DESC`,
    [user.id],
  );
  const projects = await visibleForgejoProjects(user.id, memberProjects);
  const projectIds = projects.map((project) => project.id);
  const { teammatesPage } = await searchParams;
  const [{ rows: reviews }, { rows: [activity] }, { rows: teammates }] = await Promise.all([
    pool.query<Review>(
      `SELECT r.id, r.project_id, p.name AS project_name, r.pr_number, r.status, r.created_at
         FROM pr_reviews r JOIN projects p ON p.id = r.project_id
        WHERE r.project_id = ANY($1::bigint[])
        ORDER BY r.created_at DESC, r.id DESC LIMIT 8`,
      [projectIds],
    ),
    pool.query<{ messages: string; reviews: string; failures: string }>(
      `SELECT (SELECT count(*) FROM project_chat_messages WHERE project_id = ANY($1::bigint[])) AS messages,
              count(*) AS reviews,
              count(*) FILTER (WHERE status = 'failed') AS failures
         FROM pr_reviews WHERE project_id = ANY($1::bigint[])`,
      [projectIds],
    ),
    pool.query<Teammate>(
      `SELECT u.id, u.display_name, array_agg(p.id::text ORDER BY p.name, p.id) AS project_ids
         FROM project_members pm
         JOIN project_members viewer ON viewer.project_id = pm.project_id AND viewer.user_id = $2
         JOIN users u ON u.id = pm.user_id
         JOIN projects p ON p.id = pm.project_id
        WHERE pm.project_id = ANY($1::bigint[]) AND pm.user_id <> $2
        GROUP BY u.id, u.display_name
        ORDER BY lower(u.display_name), u.id`,
      [projectIds, user.id],
    ),
  ]);
  const forgejoUrl = forgejoHomeUrl();
  const metrics = [
    { label: "Projects", value: projects.length },
    { label: "Teammates", value: teammates.length },
    { label: "Chat messages", value: activity.messages },
    { label: "AI reviews", value: activity.reviews, note: Number(activity.failures) > 0 ? `${activity.failures} failed` : null },
  ];

  return (
    <main className="mx-auto w-full max-w-6xl px-5 pb-16 pt-8 sm:px-8 sm:pt-10">
      <header className="flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-line bg-panel bg-[radial-gradient(ellipse_at_top_right,#8eb8f221,transparent_55%)] p-6 sm:p-8">
        <div className="min-w-0">
          <p className="font-mono text-xs font-medium uppercase tracking-widest text-accent">Workspace overview</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight wrap-anywhere sm:text-4xl">Welcome, {user.display_name}</h1>
          <p className="mt-2 text-sm text-muted wrap-anywhere">{user.email}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {forgejoUrl && <a href={forgejoUrl} className="button">Open Forgejo <span aria-hidden="true" className="ml-2">↗</span></a>}
          <Link href="/projects" className="button button-primary">Manage projects</Link>
        </div>
      </header>

      <dl aria-label="All-time activity across your projects" className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {metrics.map((metric) => (
          <div key={metric.label} className="min-w-0 rounded-xl border border-line bg-panel px-4 py-3.5 sm:px-5">
            <dt className="text-sm text-muted">{metric.label}</dt>
            <dd className="mt-1 flex flex-wrap items-baseline gap-x-2">
              <span className="text-2xl font-semibold tabular-nums">{metric.value}</span>
              {metric.note && <span className="text-xs text-danger">{metric.note}</span>}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Projects projects={projects} />
        <div className="lg:col-start-2 lg:row-span-2">
          <Teammates teammates={teammates} projects={projects} requestedPage={teammatesPage} />
        </div>
        <RecentReviews reviews={reviews} />
      </div>
    </main>
  );
}

export default function Home({ searchParams }: PageProps<"/">) {
  return <Suspense fallback={<p role="status" className="mx-auto max-w-6xl px-5 py-8 sm:px-8">Loading Gitka…</p>}><HomeContent searchParams={searchParams} /></Suspense>;
}
