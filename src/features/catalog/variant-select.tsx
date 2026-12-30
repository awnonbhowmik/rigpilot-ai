"use client";

import { useRouter } from "next/navigation";
import { variantOptionLabel } from "@/features/catalog/model/variants";
import type { Component } from "@/types/domain";

export function VariantSelect({
  family,
  options,
  current,
  onChange,
}: {
  family: string;
  options: readonly Component[];
  current: string;
  onChange: (id: string) => void;
}) {
  return (
    <label className="catalog-variant-select">
      <span>{options.length} variants</span>
      <select
        aria-label={`Variant for ${family}`}
        value={current}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((part) => (
          <option key={part.id} value={part.id}>
            {variantOptionLabel(part)}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ProductVariantSelect({
  family,
  options,
  current,
  suffix,
}: {
  family: string;
  options: readonly Component[];
  current: string;
  suffix: string;
}) {
  const router = useRouter();
  return (
    <VariantSelect
      family={family}
      options={options}
      current={current}
      onChange={(id) => {
        if (id !== current && options.some((part) => part.id === id))
          router.push(`/catalog/${id}${suffix}`);
      }}
    />
  );
}
