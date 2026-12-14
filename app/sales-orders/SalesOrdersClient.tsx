"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import TambahanPanel from "./TambahanPanel";
import { useCan } from "@/lib/AccessContext";
import CreateSalesOrderForm from "./components/CreateSalesOrderForm";
import EditSalesOrderForm from "./components/EditSalesOrderForm";
import ShippedCell from "./components/ShippedCell";
import DeleteSalesOrderDialog from "./components/DeleteSalesOrderDialog";
import ImportSalesOrdersPanel from "./components/ImportSalesOrdersPanel";
import type { ItemOption, Order, SalesOrderTypeOption } from "./components/types";
import { formatTruckTime } from "./components/helpers";
import { usePageLabels } from "@/lib/hooks/usePageLabels";
import { SO_TYPE_SALES_PAGE_LABELS } from "@/lib/salesOrderTypeLabels";
const OVERALL_STATUS_STYLES: Record<string, string> = {
  NOT_STARTED: "bg-zinc-700 text-zinc-100 ring-1 ring-zinc-500",
  PARTIAL: "bg-yellow-500/15 text-yellow-300 ring-1 ring-yellow-500/50",
  COMPLETE: "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/50",
};
const STATUS_STYLES: Record<string, string> = {
  PENDING: "bg-zinc-700 text-zinc-100 ring-1 ring-zinc-500",
  PICKING: "bg-yellow-500/15 text-yellow-300 ring-1 ring-yellow-500/50",
  SHIPPED: "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/50",
};
type SortDirection = "asc" | "desc";

export default function SalesOrdersClient({
  orders,
  allItems,
  page,
  totalPages,
  totalCount,
  isAdmin,
  salesOrderTypes,
  typeFilter,
}: {
  orders: Order[];
  allItems: ItemOption[];
  page: number;
  totalPages: number;
  totalCount: number;
  isAdmin: boolean;
  salesOrderTypes: SalesOrderTypeOption[];
  // "" = all, a type id, or "none" (orders with no type)
  typeFilter: string;
}) {
  const router = useRouter();
  const can = useCan();
  const canCreate = can("so.create");
  const canEdit = can("so.edit");
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [editingId, setEditingId] = useState<number | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState<Order[] | null>(null);
  const [searching, setSearching] = useState(false);
  // The SO whose Delete window is open (Manager only).
  const [deletingSo, setDeletingSo] = useState<string | null>(null);
    const labels = usePageLabels("sales_page", SO_TYPE_SALES_PAGE_LABELS);
  const typeNameById = useMemo(
    () => new Map(salesOrderTypes.map((t) => [t.id, t.name])),
    [salesOrderTypes]
  );
  useEffect(() => {
    if (!search.trim()) {
      setSearchResults(null);
      return;
    }

    const handle = setTimeout(async () => {
      setSearching(true);
      const typeParam = typeFilter ? `&type=${encodeURIComponent(typeFilter)}` : "";
      const res = await fetch(`/api/sales-orders/search?q=${encodeURIComponent(search.trim())}${typeParam}`);
      setSearching(false);
      if (res.ok) {
        const results: Order[] = await res.json();
        setSearchResults(results);
        // Found through its Tambahan: open it, so the Tambahan panel shows.
        const viaTambahan = results.filter((o) => o.matchedVia).map((o) => o.id);
        if (viaTambahan.length > 0) setExpanded((prev) => new Set([...prev, ...viaTambahan]));
      }
    }, 300);

    return () => clearTimeout(handle);
  }, [search, typeFilter]);

  function goToPage(p: number) {
    router.push(`/sales-orders?page=${p}${typeFilter ? `&type=${encodeURIComponent(typeFilter)}` : ""}`);
  }

  // Switching the type filter starts again from page 1.
  function setTypeFilter(value: string) {
    router.push(value ? `/sales-orders?type=${encodeURIComponent(value)}` : "/sales-orders");
  }

  const typeFilterOptions = [
    { value: "", label: labels.filter_all },
    ...salesOrderTypes.map((t) => ({ value: String(t.id), label: t.name })),
    { value: "none", label: labels.no_type },
  ];

  function toggle(id: number) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSort() {
    setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
  }

  const sortedOrders = useMemo(() => {
    const base = searchResults ?? orders;
    const copy = [...base];
    copy.sort((a, b) => {
      const cmp = a.soNumber.localeCompare(b.soNumber, undefined, { numeric: true });
      return sortDirection === "asc" ? cmp : -cmp;
    });
    return copy;
  }, [orders, searchResults, sortDirection]);

  return (
    <div>
       <header className="mb-8">
              <h1 className="text-2xl font-semibold">{labels.sales_orders_header}</h1>
              <p className="text-zinc-300 text-sm mt-1">
                {labels.header_description}
              </p>
            </header>
      
      {canCreate && (
        <div className="mb-8 space-y-3">
          <CreateSalesOrderForm allItems={allItems} salesOrderTypes={salesOrderTypes} />
          <ImportSalesOrdersPanel />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 mb-3">
        <span className="text-xs text-zinc-300 mr-1">{labels.document_type}</span>
        {typeFilterOptions.map((option) => (
          <button
            key={option.value || "all"}
            type="button"
            onClick={() => setTypeFilter(option.value)}
            className={`px-3 py-1 rounded-md border text-xs font-mono transition-colors ${
              typeFilter === option.value
                ? "border-amber-500 bg-amber-500/10 text-amber-400"
                : "border-zinc-700 text-zinc-200 hover:text-zinc-100 hover:bg-zinc-800/80"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <input
        type="text"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={labels.search_placeholder}
        className="w-full px-3 py-2 rounded-md bg-zinc-900 border border-zinc-500 text-sm mb-3 focus:outline-none focus:border-amber-500"
      />

      <p className="text-xs text-zinc-400 mb-3">
        {searching
          ? "Searching..."
          : searchResults !== null
          ? `${sortedOrders.length.toLocaleString()} result(s) for "${search.trim()}"`
          : `Page ${page} of ${totalPages} · ${labels.total} ${totalCount.toLocaleString()} ${labels.sales_orders}`}
      </p>

      <div className="border border-zinc-700 rounded-lg overflow-hidden mb-4">
        <table className="w-full text-sm">
          <thead>
            <tr className="table-head text-left">
              <th className="px-4 py-3 font-medium w-8"></th>
              <th className="px-4 py-3 font-medium">
                <button
                  onClick={toggleSort}
                  className="flex items-center gap-1 hover:text-zinc-300 transition-colors"
                >
                  {labels.th_so_number}
                  <span className="text-[10px]">{sortDirection === "asc" ? "▲" : "▼"}</span>
                </button>
              </th>
              <th className="px-4 py-3 font-medium">{labels.th_date}</th>
              <th className="px-4 py-3 font-medium">{labels.th_status}</th>
              <th className="px-4 py-3 font-medium">{labels.th_picked_by}</th>
              <th className="px-4 py-3 font-medium text-right">{labels.th_items}</th>
              <th className="px-4 py-3 font-medium w-24"></th>
            </tr>
          </thead>
          <tbody>
            {sortedOrders.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-zinc-400">
                  No sales orders yet.
                </td>
              </tr>
            ) : (
              sortedOrders.map((order) => {
                const isOpen = expanded.has(order.id);
                const isEditing = editingId === order.id;

                return (
                  <Fragment key={order.id}>
                    <tr
                      className={`border-t border-zinc-700 hover:bg-zinc-900/50 cursor-pointer ${isOpen ? "row-open" : ""}`}
                      onClick={() => toggle(order.id)}
                    >
                      <td className="px-4 py-3">
                        <span
                          className={`text-zinc-300 text-xs transition-transform inline-block ${
                            isOpen ? "rotate-90" : ""
                          }`}
                        >
                          ▶
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-amber-500">
                        {order.salesOrderTypeId != null && typeNameById.has(order.salesOrderTypeId) && (
                          <span className="mr-2 text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-100">
                            {typeNameById.get(order.salesOrderTypeId)}
                          </span>
                        )}
                        {order.soNumber}
                        {order.matchedVia && (
                          <div className="mt-0.5 text-[10px] font-sans text-zinc-300">
                            via Tambahan <span className="font-mono text-zinc-200">{order.matchedVia}</span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-zinc-200">
                        {new Date(order.orderDate).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded ${OVERALL_STATUS_STYLES[order.overallStatus]}`}
                        >
                          {order.overallStatus.replace("_", " ")}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-zinc-300 text-xs">
                        {order.pickedByUsers.length === 0 ? "—" : order.pickedByUsers.join(", ")}
                      </td>
                      <td className="px-4 py-3 text-right text-zinc-200">{order.items.length}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {canEdit && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingId(isEditing ? null : order.id);
                              if (!isOpen) toggle(order.id);
                            }}
                            className="text-xs text-amber-500 hover:underline"
                          >
                            {isEditing ? labels.cancel : labels.edit}
                          </button>
                        )}
                        {isAdmin && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeletingSo(order.soNumber);
                            }}
                            className="ml-3 text-xs text-red-400 hover:underline"
                          >
                            {labels.delete}
                          </button>
                        )}
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="row-detail border-t border-zinc-700/60 bg-zinc-950/40">
                        <td colSpan={7} className="px-4 py-4">
                          {isEditing && canEdit ? (
                            <EditSalesOrderForm
                              order={order}
                              allItems={allItems}
                              salesOrderTypes={salesOrderTypes}
                              onDone={() => setEditingId(null)}
                            />
                          ) : (
                            <>
                            <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1 mb-3 text-xs">
                              <div>
                                <span className="text-zinc-300">{labels.truck_enter}: </span>
                                <span className="text-zinc-100 font-mono">
                                  {formatTruckTime(order.truckEnterTime as string | null)}
                                </span>
                              </div>
                              <div>
                                <span className="text-zinc-300">{labels.truck_leave}: </span>
                                <span className="text-zinc-100 font-mono">
                                  {formatTruckTime(order.truckLeaveTime as string | null)}
                                </span>
                              </div>
                              <div className="text-zinc-400">{labels.truck_times_note}</div>
                            </div>
                            <table className="w-full text-xs">
                              <thead>
                                <tr className="table-head-sub text-left">
                                  <th className="py-2 px-2 font-medium">{labels.th_sku}</th>
                                  <th className="py-2 px-2 font-medium">{labels.products}</th>
                                  {/* <th className="py-2 px-2 font-medium text-right">Carton/Pallet</th> */}
                                  {/* <th className="py-2 px-2 font-medium text-right">xxx</th> */}
                                  <th className="py-2 px-2 font-medium">{labels.th_ordered}</th>
                                  <th className="py-2 px-2 font-medium">{labels.th_shipped}</th>
                                  <th className="py-2 px-2 font-medium">{labels.th_status}</th>
                                  <th className="py-2 px-2 font-medium">{labels.th_picked_from}</th>
                                  <th className="py-2 px-2 font-medium">{labels.th_shipped_by}</th>
                                </tr>
                              </thead>
                              <tbody>
                                {order.items.map((line, i) => (
                                  <tr key={i} className="border-t border-zinc-700/60">
                                    <td className="py-1.5 px-2 font-mono text-zinc-100">{line.itemSku}</td>
                                    <td className="py-1.5 px-2 text-zinc-300">{line.itemName}</td>
                                    {/* <td className="py-1.5 px-2 text-right font-mono text-zinc-200">
                                      {line.palletCartonQty.toLocaleString()}
                                    </td> */}
                                    <td className="py-1.5 px-2 font-mono">
                                      {line.quantity.toLocaleString()}
                                    </td>
                                    <td className="py-1.5 px-2 font-mono">
                                      <ShippedCell order={order} line={line} isAdmin={isAdmin} />
                                    </td>
                                    <td className="py-1.5 px-2">
                                      <span
                                        className={`text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded ${STATUS_STYLES[line.status]}`}
                                      >
                                        {line.status}
                                      </span>
                                    </td>
                                    <td className="py-1.5 px-2">
                                      {line.pickedFrom.length === 0 ? (
                                        <span className="text-zinc-400">—</span>
                                      ) : (
                                        <div className="space-y-0.5">
                                          {line.pickedFrom.map((source, j) => (
                                            <div key={j} className="font-mono text-zinc-200">
                                              <span className="text-amber-500">{source.locationCode}</span>
                                              {" · "}
                                              {source.quantity.toLocaleString()}
                                              {source.type === "DEFAULT_PICKING" && (
                                                <span className="text-purple-400"> (default)</span>
                                              )}
                                              <span className="text-zinc-400"> — {source.username}</span>
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </td>
                                    <td className="py-1.5 px-2">
                                      {line.shippedBy.length === 0 ? (
                                        <span className="text-zinc-400">—</span>
                                      ) : (
                                        <div className="space-y-0.5">
                                          {line.shippedBy.map((s, j) => (
                                            <div key={j} className="font-mono text-zinc-200">
                                              {s.username} · {s.quantity.toLocaleString()}
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                            </>
                          )}
                          <TambahanPanel soNumber={order.soNumber} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {deletingSo !== null && (
        <DeleteSalesOrderDialog
          soNumber={deletingSo}
          labels={labels}
          onClose={() => setDeletingSo(null)}
          onDeleted={() => {
            const gone = deletingSo;
            setDeletingSo(null);
            setSearchResults((current) => current && current.filter((o) => o.soNumber !== gone));
            router.refresh();
          }}
        />
      )}

      {searchResults === null && totalPages > 1 && (
        <div className="flex items-center justify-between">
          <button
            onClick={() => goToPage(page - 1)}
            disabled={page <= 1}
            className="btn-secondary px-4 py-2 rounded-md text-sm"
          >
            ← Previous
          </button>
          <span className="text-xs text-zinc-300">
            Page {page} of {totalPages}
          </span>
          <button
            onClick={() => goToPage(page + 1)}
            disabled={page >= totalPages}
            className="btn-secondary px-4 py-2 rounded-md text-sm"
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}