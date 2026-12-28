import "server-only";
import { validateEnvironment } from "@/lib/validation/environment";

export const serverEnvironment = () => validateEnvironment(process.env);
