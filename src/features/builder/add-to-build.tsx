"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Component } from "@/types/domain";
import { updateManualDraft } from "./draft-store";
import { builderRow } from "@/features/catalog/model/links";

export function AddToBuild({
  part,
  replace,
  fromPicker = false,
}: {
  part: Component;
  replace?: string;
  fromPicker?: boolean;
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  return (
    <div className="add-to-build">
      <Button
        type="button"
        onClick={() => {
          const result = updateManualDraft(
            replace
              ? { type: "replace", id: replace, part }
              : { type: "add", part },
          );
          if (result.error) setMessage(result.error);
          else
            router.push(
              fromPicker || replace ? builderRow(part.kind) : "/builder/manual",
            );
        }}
      >
        <Plus size={17} />{" "}
        {replace ? "Replace Selected Component" : "Add to Build"}
      </Button>
      {message && (
        <p className="form-error" role="alert">
          {message}
        </p>
      )}
    </div>
  );
}
