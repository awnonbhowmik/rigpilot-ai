import { z } from "zod";

export const recordId = z.uuid({ version: "v4" });
