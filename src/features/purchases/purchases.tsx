"use client";

import { RecordedHardwareVisual } from "@/features/owner/recorded-hardware-visual";
import { useState, type FormEvent } from "react";
import { usePrivateBuild } from "../owner/session";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { purchaseBalance, paidAmount } from "@/features/owner/model/accounting";
import {
  adjustmentData,
  hardwareName,
  purchaseData,
  purchaseStatus,
} from "@/features/owner/model/model";
import { retailers } from "@/config/retailers";
import type { Component } from "@/types/domain";
import { useTracking } from "../owner/client";
import {
  choices,
  currency,
  displayMoney,
  Feedback,
  HardwareFields,
  optional,
  parseForm,
  readHardware,
  today,
  useParts,
  value,
} from "../owner/shared";

const progression = purchaseStatus.options.slice(0, 5);
export function PurchaseWorkspace({ initial }: { initial?: Component }) {
  const state = useTracking();
  const { build } = usePrivateBuild();
  const [open, setOpen] = useState(Boolean(initial));
  const [error, setError] = useState("");
  const [date] = useState(today);
  const [query, setQuery] = useState("");
  const current = state.value;
  const { parts, error: catalogError } = useParts(
    initial,
    current?.inventory.flatMap(({ data }) =>
      data.hardware.type === "component" ? [data.hardware.component] : [],
    ) ?? [],
  );
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    try {
      const data = parseForm(purchaseData, {
        hardware: readHardware(form, parts),
        buildId: optional(form, "build"),
        status: value(form, "status"),
        quantity: Number(value(form, "quantity")),
        retailerId: value(form, "retailer"),
        seller: optional(form, "seller"),
        condition: value(form, "condition"),
        purchasedOn: value(form, "date"),
        unitPriceCents: currency(form, "item"),
        shippingCents: currency(form, "shipping", null),
        taxCents: currency(form, "tax", null),
        discountCents: currency(form, "discount", 0),
        url: optional(form, "url"),
        orderReference: optional(form, "reference"),
        notes: value(form, "notes"),
      });
      if (
        await state.perform(
          { op: "record-purchase", id: crypto.randomUUID(), data },
          "Purchase recorded.",
        )
      )
        setOpen(false);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not record this purchase.",
      );
    }
  }
  return (
    <div className="tracking-stack">
      <Feedback state={state} local={error || catalogError} />
      {current && (
        <>
          <div>
            <Button type="button" onClick={() => setOpen(!open)}>
              Record purchase
            </Button>
          </div>
          {open && (
            <Card className="feature-card">
              <h2>Record purchase details</h2>
              <form
                className="feature-form"
                onSubmit={(event) => void save(event)}
              >
                <HardwareFields parts={parts} initial={initial} />
                <div className="compatibility-inputs">
                  <label>
                    Associated build
                    <select name="build" defaultValue={build?.id ?? ""}>
                      <option value="">Personal purchase</option>
                      {current.builds.map(({ id, data }) => (
                        <option value={id} key={id}>
                          {data.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Status
                    <select name="status" defaultValue="ordered">
                      {choices(progression)}
                    </select>
                  </label>
                  <label>
                    Retailer
                    <input
                      name="retailer"
                      list="purchase-retailers"
                      required
                      maxLength={160}
                    />
                  </label>
                  <datalist id="purchase-retailers">
                    {retailers.map(({ id, name }) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </datalist>
                  <label>
                    Seller
                    <input name="seller" maxLength={160} />
                  </label>
                  <label>
                    Purchase date
                    <input
                      type="date"
                      name="date"
                      defaultValue={date}
                      required
                    />
                  </label>
                  <label>
                    Condition
                    <select name="condition">
                      {choices(["new", "used", "refurbished", "unknown"])}
                    </select>
                  </label>
                  <label>
                    Quantity
                    <input
                      type="number"
                      name="quantity"
                      min="1"
                      max="100"
                      defaultValue="1"
                      required
                    />
                  </label>
                  <label>
                    Unit product price USD
                    <input name="item" inputMode="decimal" required />
                  </label>
                  <label>
                    Total shipping USD
                    <input name="shipping" inputMode="decimal" />
                  </label>
                  <label>
                    Total tax USD
                    <input name="tax" inputMode="decimal" />
                  </label>
                  <label>
                    Total discount USD
                    <input name="discount" inputMode="decimal" />
                  </label>
                  <label>
                    Product URL
                    <input type="url" name="url" />
                  </label>
                  <label>
                    Order reference
                    <input name="reference" maxLength={100} />
                  </label>
                </div>
                <label>
                  Notes
                  <textarea name="notes" maxLength={1600} />
                </label>
                <p>
                  Enter zero for a waived receipt charge. Planned entries can
                  leave shipping and tax unknown. Leave financial credentials
                  and payment card details out of the record.
                </p>
                <div className="draft-controls">
                  <Button disabled={state.busy} type="submit">
                    Save purchase
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setOpen(false)}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            </Card>
          )}
          <label>
            Find purchase
            <input
              value={query}
              onChange={({ target }) => setQuery(target.value)}
            />
          </label>
          {!current.purchases.length && (
            <Card className="feature-card">
              <h2>No purchases recorded</h2>
              <p>
                Record a planned or completed order to track build spending.
              </p>
            </Card>
          )}
          {current.purchases
            .filter(({ data }) =>
              hardwareName(data.hardware)
                .toLowerCase()
                .includes(query.toLowerCase()),
            )
            .map((item) => {
              const { data } = item;
              const balance = purchaseBalance(item, current.adjustments);
              const received = ["delivered", "installed"].includes(
                item.paymentStatus,
              );
              const intake = current.inventory.find(
                ({ purchaseId }) => purchaseId === item.id,
              );
              const choicesRemaining = progression.slice(
                progression.indexOf(item.paymentStatus) + 1,
              );
              const adjustments = current.adjustments.filter(
                ({ data: entry }) => entry.purchaseId === item.id,
              );
              return (
                <Card key={item.id} className="feature-card">
                  <div className="hardware-inline">
                    <RecordedHardwareVisual hardware={data.hardware} />
                    <h2>{hardwareName(data.hardware)}</h2>
                  </div>
                  <p>
                    {item.paymentStatus} · {data.purchasedOn} ·{" "}
                    {data.retailerId}
                    {data.seller && ` · ${data.seller}`}
                  </p>
                  <dl className="detail-list">
                    <div>
                      <dt>Build</dt>
                      <dd>
                        {current.builds.find(({ id }) => id === data.buildId)
                          ?.data.name ?? "Personal purchase"}
                      </dd>
                    </div>
                    <div>
                      <dt>Order quantity</dt>
                      <dd>
                        {data.quantity} · {balance.remainingUnits} retained
                      </dd>
                    </div>
                    <div>
                      <dt>Total recorded charges</dt>
                      <dd>{displayMoney(paidAmount(data))}</dd>
                    </div>
                    <div>
                      <dt>Refunds and net paid</dt>
                      <dd>
                        {displayMoney(balance.refundCents)} refunded ·{" "}
                        {displayMoney(balance.actualCents)} paid
                      </dd>
                    </div>
                  </dl>
                  {data.url && (
                    <a
                      className="section-link"
                      href={data.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open retailer listing
                    </a>
                  )}
                  {data.notes && <p>{data.notes}</p>}
                  {progression.includes(item.paymentStatus) &&
                    !!choicesRemaining.length && (
                      <form
                        className="tracking-inline"
                        onSubmit={(event) => {
                          event.preventDefault();
                          const form = new FormData(event.currentTarget);
                          const status = purchaseData.shape.status.safeParse(
                            value(form, "status"),
                          );
                          setError("");
                          try {
                            if (status.success)
                              void state.perform(
                                {
                                  op: "purchase-status",
                                  id: item.id,
                                  status: status.data,
                                  shippingCents:
                                    currency(form, "shipping") ?? undefined,
                                  taxCents: currency(form, "tax") ?? undefined,
                                },
                                "Purchase status updated.",
                              );
                          } catch (failure) {
                            setError(
                              failure instanceof Error
                                ? failure.message
                                : "Could not update the status.",
                            );
                          }
                        }}
                      >
                        <label>
                          Next status
                          <select name="status">
                            {choices(choicesRemaining)}
                          </select>
                        </label>
                        {data.shippingCents === null && (
                          <label>
                            Actual shipping USD
                            <input
                              name="shipping"
                              inputMode="decimal"
                              required
                            />
                          </label>
                        )}
                        {data.taxCents === null && (
                          <label>
                            Actual tax USD
                            <input name="tax" inputMode="decimal" required />
                          </label>
                        )}
                        <Button
                          disabled={state.busy}
                          type="submit"
                          variant="outline"
                        >
                          Update purchase status
                        </Button>
                      </form>
                    )}
                  {received && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={Boolean(intake) || state.busy}
                      onClick={() =>
                        void state.perform(
                          { op: "intake", id: item.id },
                          "Delivered units added to inventory.",
                        )
                      }
                    >
                      {intake
                        ? "Already added to inventory"
                        : "Add delivered units to inventory"}
                    </Button>
                  )}
                  {balance.remainingUnits > 0 && (
                    <details>
                      <summary>
                        {received ? "Record a return" : "Record a cancellation"}
                      </summary>
                      <form
                        className="feature-form"
                        onSubmit={(event) => {
                          event.preventDefault();
                          const form = new FormData(event.currentTarget);
                          setError("");
                          try {
                            const adjustment = parseForm(adjustmentData, {
                              purchaseId: item.id,
                              reason: received ? "return" : "cancellation",
                              quantity: Number(value(form, "quantity")),
                              refundCents: currency(form, "refund", 0),
                              notes: value(form, "notes"),
                            });
                            void state.perform(
                              {
                                op: "adjust-purchase",
                                id: crypto.randomUUID(),
                                data: adjustment,
                              },
                              "Purchase adjustment recorded.",
                            );
                          } catch (failure) {
                            setError(
                              failure instanceof Error
                                ? failure.message
                                : "Could not record the adjustment.",
                            );
                          }
                        }}
                      >
                        <div className="compatibility-inputs">
                          <label>
                            Adjusted units
                            <input
                              name="quantity"
                              min="1"
                              max={balance.remainingUnits}
                              type="number"
                              required
                              defaultValue="1"
                            />
                          </label>
                          <label>
                            Actual refund USD
                            <input name="refund" inputMode="decimal" />
                          </label>
                          <label>
                            Reason notes
                            <input name="notes" maxLength={1600} />
                          </label>
                        </div>
                        <div>
                          <Button
                            disabled={state.busy}
                            type="submit"
                            variant="outline"
                          >
                            Confirm purchase adjustment
                          </Button>
                        </div>
                      </form>
                    </details>
                  )}
                  {!!adjustments.length && (
                    <details>
                      <summary>Adjustment history</summary>
                      <ul>
                        {adjustments.map(({ id, data: row, updatedAt }) => (
                          <li key={id}>
                            {updatedAt.slice(0, 10)} · {row.reason} ·{" "}
                            {row.quantity} units ·{" "}
                            {displayMoney(row.refundCents)} refunded {row.notes}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </Card>
              );
            })}
        </>
      )}
    </div>
  );
}
