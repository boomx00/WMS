"use client";

import { Fragment, useState } from "react";

type Role = { id: number; name: string; isSuper: boolean };
// `group`: the navbar dropdown it's in (e.g. Master Data), listed under a parent row.
type Page = { path: string; label: string; group: string | null };
type Action = {
  key: string;
  page: string;
  label: string;
  hint: string | null;
  // Grouped actions (Settings tabs) are listed under a parent row.
  group: string | null;
  groupHint: string | null;
  short: string | null;
};
type PdaMenu = { key: string; label: string };
type PdaFeature = { key: string; menu: string; label: string; hint: string | null };

type Tab = "web" | "pda";

// One change = one checkbox: a web page, a web action, or a PDA feature for a role.
type Change = { roleId: number; pagePath?: string; actionKey?: string; pdaKey?: string; allowed: boolean };

// Header cells: stuck to the top of the scroll area, solid background, line
// underneath (a shadow, since sticky cells lose their border when scrolled).
const HEAD_CELL = "px-4 py-3 font-semibold sticky top-0 bg-zinc-800 shadow-[inset_0_-1px_0_var(--line-700)]";

const pageId = (roleId: number, path: string) => `${roleId}:p:${path}`;
const actionId = (roleId: number, key: string) => `${roleId}:a:${key}`;
const pdaId = (roleId: number, key: string) => `${roleId}:d:${key}`;
const changeId = (c: Change) =>
  c.pagePath !== undefined
    ? pageId(c.roleId, c.pagePath)
    : c.actionKey !== undefined
      ? actionId(c.roleId, c.actionKey)
      : pdaId(c.roleId, c.pdaKey!);

export default function PermissionsClient({
  roles,
  pages,
  actions,
  pdaMenus,
  pdaFeatures,
  initialPageGrants,
  initialActionGrants,
  initialPdaGrants,
}: {
  roles: Role[];
  pages: Page[];
  actions: Action[];
  pdaMenus: PdaMenu[];
  pdaFeatures: PdaFeature[];
  initialPageGrants: { roleId: number; pagePath: string }[];
  initialActionGrants: { roleId: number; actionKey: string }[];
  initialPdaGrants: { roleId: number; pdaKey: string }[];
}) {
  const [tab, setTab] = useState<Tab>("web");
  const [granted, setGranted] = useState<Set<string>>(
    () =>
      new Set([
        ...initialPageGrants.map((g) => pageId(g.roleId, g.pagePath)),
        ...initialActionGrants.map((g) => actionId(g.roleId, g.actionKey)),
        ...initialPdaGrants.map((g) => pdaId(g.roleId, g.pdaKey)),
      ])
  );
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const editableRoles = roles.filter((r) => !r.isSuper);
  const superRoles = roles.filter((r) => r.isSuper);

  function withKeys(prev: Set<string>, ids: string[], on: boolean) {
    const next = new Set(prev);
    for (const id of ids) {
      if (on) next.add(id);
      else next.delete(id);
    }
    return next;
  }

  async function apply(changes: Change[]) {
    if (changes.length === 0) return;
    setError(null);
    const ids = changes.map(changeId);

    // Optimistic: flip now, roll back any that fail.
    setGranted((prev) => {
      let next = prev;
      for (const c of changes) next = withKeys(next, [changeId(c)], c.allowed);
      return next;
    });
    setPending((prev) => withKeys(prev, ids, true));

    const results = await Promise.all(
      changes.map(async (c) => {
        try {
          const res = await fetch("/api/permissions", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(c),
          });
          if (!res.ok) throw new Error((await res.json()).error ?? "Failed to save");
          return null;
        } catch (err) {
          return { change: c, message: err instanceof Error ? err.message : "Failed to save" };
        }
      })
    );

    const failed = results.filter((r): r is NonNullable<typeof r> => r !== null);
    if (failed.length > 0) {
      setGranted((prev) => {
        let next = prev;
        for (const f of failed) next = withKeys(next, [changeId(f.change)], !f.change.allowed);
        return next;
      });
      setError(failed[0].message);
    }
    setPending((prev) => withKeys(prev, ids, false));
  }

  // Column header click: grant everything on the current tab if anything is
  // missing, else revoke everything on the current tab.
  function toggleRole(roleId: number) {
    const all: Change[] =
      tab === "web"
        ? [
            ...pages.map((p) => ({ roleId, pagePath: p.path, allowed: true })),
            ...actions.map((a) => ({ roleId, actionKey: a.key, allowed: true })),
          ]
        : pdaFeatures.map((f) => ({ roleId, pdaKey: f.key, allowed: true }));
    const allOn = all.every((c) => granted.has(changeId(c)));
    apply(
      all
        .filter((c) => granted.has(changeId(c)) === allOn)
        .map((c) => ({ ...c, allowed: !allOn }))
    );
  }

  // Parent row (e.g. Master Data): tick every page in the group, or untick
  // them all if they're all on. It isn't saved itself — it only reflects its
  // pages. Their actions (↳) are left as they are.
  function toggleGroup(roleId: number, groupPages: Page[]) {
    const isOn = (p: Page) => granted.has(pageId(roleId, p.path));
    const allOn = groupPages.every(isOn);
    apply(
      groupPages
        .filter((p) => isOn(p) === allOn)
        .map((p) => ({ roleId, pagePath: p.path, allowed: !allOn }))
    );
  }

  if (editableRoles.length === 0) {
    return (
      <div className="border border-zinc-700 rounded-lg p-8 text-center text-sm text-zinc-300">
        No other roles yet. Create one on the Roles page.
      </div>
    );
  }

  const tabs: { key: Tab; label: string }[] = [
    { key: "web", label: "Web app" },
    { key: "pda", label: "PDA" },
  ];

  return (
    <div>
      <div className="flex gap-1 mb-4 border border-zinc-700 rounded-lg p-1 w-fit">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
              tab === t.key ? "bg-amber-500 text-zinc-950" : "text-zinc-200 hover:text-zinc-100"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <p className="text-zinc-300 text-sm mb-4">
        {tab === "web" ? (
          <>
            Which web pages each role can open, and what it can do on them. Changes apply on the
            user&apos;s next page load. A role with no pages can&apos;t log in to the web app.
            Actions (↳) apply to the web app only (except the Settings tabs&apos; Edit, which applies everywhere).
          </>
        ) : (
          <>
            Which PDA menus and operations each role can use. The server enforces changes on the
            next scan; the PDA menu updates when the user goes back to its home screen. A role
            with no PDA features can&apos;t log in on the PDA. A PDA menu only shows if at least
            one feature in it is ticked.
          </>
        )}
      </p>

      {error && (
        <div className="mb-4 px-4 py-2 rounded-md border border-red-900 bg-red-950/40 text-sm text-red-300">
          {error}
        </div>
      )}

      {/* Its own scroll area (both ways), so the role names (header row) and
          the page / feature names (first column) stay in view. */}
      <div className="border border-zinc-700 rounded-lg overflow-auto max-h-[calc(100vh-13rem)]">
        <table className="w-full text-sm">
          <thead>
            <tr className="table-head text-left">
              <th className={`${HEAD_CELL} left-0 z-30`}>
                {tab === "web" ? "Page / action" : "PDA menu / feature"}
              </th>
              {superRoles.map((r) => (
                <th key={r.id} className={`${HEAD_CELL} z-20 text-center whitespace-nowrap`}>
                  {r.name}
                </th>
              ))}
              {editableRoles.map((r) => (
                <th key={r.id} className={`${HEAD_CELL} z-20 text-center whitespace-nowrap`}>
                  <button
                    onClick={() => toggleRole(r.id)}
                    title={`Toggle everything on the ${tab === "web" ? "Web app" : "PDA"} tab for this role`}
                    className="hover:text-amber-500 transition-colors"
                  >
                    {r.name}
                  </button>
                </th>
              ))}
            </tr>
          </thead>

          {tab === "web" ? (
            <tbody>
              {pages.map((page, pageIndex) => {
                const pageActions = actions.filter((a) => a.page === page.path);
                const startsGroup = page.group !== null && page.group !== pages[pageIndex - 1]?.group;
                const groupPages = startsGroup ? pages.filter((p) => p.group === page.group) : [];
                return (
                  <Fragment key={page.path}>
                    {startsGroup && (
                      <tr className="border-t border-zinc-700 hover:bg-zinc-900/50">
                        <td className="px-4 py-3 sticky left-0 z-10 bg-zinc-950">
                          <div>{page.group}</div>
                          <div className="text-xs text-zinc-400">{groupPages.map((p) => p.label).join(", ")}</div>
                        </td>
                        {superRoles.map((r) => (
                          <td key={r.id} className="px-4 py-3 text-center text-xs text-zinc-400">
                            always
                          </td>
                        ))}
                        {editableRoles.map((r) => {
                          const on = groupPages.filter((p) => granted.has(pageId(r.id, p.path))).length;
                          const all = on === groupPages.length;
                          return (
                            <td key={r.id} className="px-4 py-3 text-center">
                              <input
                                type="checkbox"
                                checked={all}
                                // Some but not all pages on: shown as a dash.
                                ref={(el) => {
                                  if (el) el.indeterminate = on > 0 && !all;
                                }}
                                disabled={groupPages.some((p) => pending.has(pageId(r.id, p.path)))}
                                onChange={() => toggleGroup(r.id, groupPages)}
                                aria-label={`${r.name} can open every ${page.group} page`}
                                className="w-4 h-4 accent-amber-500 cursor-pointer disabled:opacity-40"
                              />
                            </td>
                          );
                        })}
                      </tr>
                    )}
                    <tr className="border-t border-zinc-700 hover:bg-zinc-900/50">
                      <td className={`${page.group ? "pl-10 pr-4" : "px-4"} py-3 sticky left-0 z-10 bg-zinc-950`}>
                        <div>{page.group ? `↳ ${page.label}` : page.label}</div>
                        <div className="text-xs text-zinc-400 font-mono">{page.path}</div>
                      </td>
                      {superRoles.map((r) => (
                        <td key={r.id} className="px-4 py-3 text-center text-xs text-zinc-400">
                          always
                        </td>
                      ))}
                      {editableRoles.map((r) => {
                        const id = pageId(r.id, page.path);
                        return (
                          <td key={r.id} className="px-4 py-3 text-center">
                            <input
                              type="checkbox"
                              checked={granted.has(id)}
                              disabled={pending.has(id)}
                              onChange={() =>
                                apply([{ roleId: r.id, pagePath: page.path, allowed: !granted.has(id) }])
                              }
                              aria-label={`${r.name} can open ${page.label}`}
                              className="w-4 h-4 accent-amber-500 cursor-pointer disabled:opacity-40"
                            />
                          </td>
                        );
                      })}
                    </tr>

                    {pageActions.map((action, i) => (
                      <Fragment key={action.key}>
                      {action.group && action.group !== pageActions[i - 1]?.group && (
                        <tr className="border-t border-zinc-700/50 bg-zinc-900/20">
                          <td className="pl-10 pr-4 py-2 sticky left-0 z-10 bg-zinc-950">
                            <div className="text-zinc-100 text-xs font-medium">↳ {action.group}</div>
                            {action.groupHint && <div className="text-[11px] text-zinc-400">{action.groupHint}</div>}
                          </td>
                          {[...superRoles, ...editableRoles].map((r) => (
                            <td key={r.id} />
                          ))}
                        </tr>
                      )}
                      <tr className="border-t border-zinc-700/50 bg-zinc-900/20">
                        <td className={`${action.group || page.group ? "pl-16" : "pl-10"} pr-4 py-2 sticky left-0 z-10 bg-zinc-950`}>
                          <div className="text-zinc-100 text-xs">↳ {action.group ? action.short ?? action.label : action.label}</div>
                          {action.hint && <div className="text-[11px] text-zinc-400">{action.hint}</div>}
                        </td>
                        {superRoles.map((r) => (
                          <td key={r.id} className="px-4 py-2 text-center text-xs text-zinc-400">
                            always
                          </td>
                        ))}
                        {editableRoles.map((r) => {
                          const id = actionId(r.id, action.key);
                          const pageOn = granted.has(pageId(r.id, page.path));
                          return (
                            <td key={r.id} className="px-4 py-2 text-center">
                              <input
                                type="checkbox"
                                checked={granted.has(id)}
                                disabled={pending.has(id) || !pageOn}
                                onChange={() =>
                                  apply([{ roleId: r.id, actionKey: action.key, allowed: !granted.has(id) }])
                                }
                                title={pageOn ? undefined : "Grant the page first"}
                                aria-label={`${r.name}: ${action.label}`}
                                className="w-3.5 h-3.5 accent-amber-500 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                              />
                            </td>
                          );
                        })}
                      </tr>
                      </Fragment>
                    ))}
                  </Fragment>
                );
              })}
            </tbody>
          ) : (
            <tbody>
              {pdaMenus.map((menu) => {
                const menuFeatures = pdaFeatures.filter((f) => f.menu === menu.key);
                return (
                  <Fragment key={menu.key}>
                    <tr className="border-t border-zinc-700 bg-zinc-900/40">
                      <td className="px-4 py-2.5 sticky left-0 z-10 bg-zinc-900">
                        <div className="font-medium">{menu.label}</div>
                        <div className="text-xs text-zinc-400">PDA menu</div>
                      </td>
                      {superRoles.map((r) => (
                        <td key={r.id} className="px-4 py-2.5 text-center text-xs text-zinc-400">
                          always
                        </td>
                      ))}
                      {editableRoles.map((r) => {
                        const shown = menuFeatures.some((f) => granted.has(pdaId(r.id, f.key)));
                        return (
                          <td
                            key={r.id}
                            className={`px-4 py-2.5 text-center text-xs ${shown ? "text-zinc-200" : "text-zinc-400"}`}
                          >
                            {shown ? "shown" : "hidden"}
                          </td>
                        );
                      })}
                    </tr>

                    {menuFeatures.map((feature) => (
                      <tr key={feature.key} className="border-t border-zinc-700/50 hover:bg-zinc-900/50">
                        <td className="pl-10 pr-4 py-2.5 sticky left-0 z-10 bg-zinc-950">
                          <div className="text-zinc-100">↳ {feature.label}</div>
                          {feature.hint && <div className="text-[11px] text-zinc-400">{feature.hint}</div>}
                        </td>
                        {superRoles.map((r) => (
                          <td key={r.id} className="px-4 py-2.5 text-center text-xs text-zinc-400">
                            always
                          </td>
                        ))}
                        {editableRoles.map((r) => {
                          const id = pdaId(r.id, feature.key);
                          return (
                            <td key={r.id} className="px-4 py-2.5 text-center">
                              <input
                                type="checkbox"
                                checked={granted.has(id)}
                                disabled={pending.has(id)}
                                onChange={() =>
                                  apply([{ roleId: r.id, pdaKey: feature.key, allowed: !granted.has(id) }])
                                }
                                aria-label={`${r.name} on PDA: ${feature.label}`}
                                className="w-4 h-4 accent-amber-500 cursor-pointer disabled:opacity-40"
                              />
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </Fragment>
                );
              })}
            </tbody>
          )}
        </table>
      </div>
      <p className="text-xs text-zinc-400 mt-3">
        {tab === "web"
          ? "Changes save as you click. Actions (↳) only work when their page is also ticked. Click a role name to toggle everything on this tab for that role."
          : "Changes save as you click. Click a role name to toggle every PDA feature for that role."}
      </p>
    </div>
  );
}
