// Texts of System Control (the "scan" section of lib/pageLabels.ts) that
// started as component fallbacks. Collected here, outside the components,
// so lib/pageLabels.ts can include them — which is what makes them show up
// (and be translatable) on Settings → Translations. The components import
// their own object from here, so a text lives in exactly one place.
// Plain module: no "use client", safe on the server.

// From app/scan/ScanForms.tsx
export const SCAN_TABS_LABELS = { th_adjust_packs: "Adjust Packs", th_approvals: "Approvals", th_my_requests: "My Requests" };

// From app/scan/_forms/AdjustForm.tsx
export const ADJUST_FORM_LABELS = {
  sent_for_approval: "Sent for approval as",
  stock_changes_after_approval: "Stock changes once it's approved (System Control → Approvals).",
  reason_required: "Reason",
  reason_missing: "Fill in the reason first",
};

// From app/scan/_forms/AdjustBulkForm.tsx
export const ADJUST_BULK_FORM_LABELS = {
  sent_for_approval: "Sent for approval as",
  stock_changes_after_approval: "Stock changes once it's approved (System Control → Approvals).",
  th_approved_by: "Approved by",
  description_required: "Description / reason",
  description_missing: "Fill in the description first",
};

// From app/scan/_forms/AdjustPacksForm.tsx
export const ADJUST_PACKS_FORM_LABELS = {
  adjust_packs_description:
    "Directly correct the loose packs of a SKU at a packs location — for count differences or entry mistakes. Logged as an ADJUSTMENT event in packs.",
  packs_location: "Packs location",
  corrected_packs: "Corrected Packs",
  sent_for_approval: "Sent for approval as",
  stock_changes_after_approval: "Stock changes once it's approved (System Control → Approvals).",
  reason_required: "Reason",
  reason_missing: "Fill in the reason first",
};

// From app/scan/_forms/CorrectQtyForm.tsx
export const CORRECT_QTY_FORM_LABELS = {
  sent_for_approval: "Sent for approval as",
  stock_changes_after_approval: "Stock changes once it's approved (System Control → Approvals).",
  reason_required: "Reason",
  reason_missing: "Fill in the reason first",
};

// From app/scan/_forms/AdjustmentHistory.tsx
export const ADJUSTMENT_HISTORY_LABELS = {
  adjustment_history: "Adjustment History",
  th_pallet: "Pallet",
  th_work_order: "MO",
  th_reason: "Reason",
  search_adjustments: "Search location, SKU, product, pallet, MO, reason…",
  no_adjustments: "No adjustments yet.",
  load_more: "Load more",
  unmarked_only_hint: "Staging location — previous / new are the unmarked (ecer) quantity",
  th_approved_by: "Approved by",
};

// From app/scan/_forms/AdjustmentApprovals.tsx
export const ADJUSTMENT_APPROVALS_LABELS = {
  approvals_title: "Adjustment Requests",
  approvals_description:
    "Adjustments waiting for approval. Approving applies each line's difference (requested − system qty when requested) to the stock as it is now, so picks and ships since then are kept.",
  status_pending: "Pending",
  status_approved: "Approved",
  status_rejected: "Rejected",
  status_cancelled: "Cancelled",
  status_all: "All",
  th_request: "Request",
  th_type: "Type",
  th_note: "Reason / description",
  no_reason: "No reason given",
  th_requested_by: "Requested by",
  th_reviewed: "Reviewed",
  th_at_request: "At request",
  th_requested: "Requested",
  th_now: "Now",
  th_after_approval: "After approval",
  th_applied: "Applied",
  kind_location: "Adjust",
  kind_bulk: "Bulk",
  kind_packs: "Packs",
  kind_pallet_qty: "Pallet Qty",
  review_note: "Note (optional, shown to the requester)",
  approve: "Approve",
  reject: "Reject",
  cancel_request: "Cancel request",
  confirm_approve: "Approve this request? Stock changes immediately.",
  confirm_cancel: "Cancel this request?",
  stock_changed: "Stock changed since the request",
  would_go_negative: "Would go below 0 — reject and count again",
  no_requests: "No requests.",
  load_more: "Load more",
  ecer: "ecer",
};

export const SCAN_EXTRA_LABELS = {
  ...SCAN_TABS_LABELS,
  ...ADJUST_FORM_LABELS,
  ...ADJUST_BULK_FORM_LABELS,
  ...ADJUST_PACKS_FORM_LABELS,
  ...CORRECT_QTY_FORM_LABELS,
  ...ADJUSTMENT_HISTORY_LABELS,
  ...ADJUSTMENT_APPROVALS_LABELS,
};
