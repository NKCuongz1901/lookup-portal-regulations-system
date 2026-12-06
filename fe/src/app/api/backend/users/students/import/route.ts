import { NextRequest } from "next/server";
import { studentImportProxy } from "@/ultis/serverStudentImport";
export function POST(request: NextRequest) { return studentImportProxy(request, false); }
