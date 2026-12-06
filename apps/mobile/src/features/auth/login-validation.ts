import { z } from "zod";

export const loginFormSchema = z.object({
  email: z.string().trim().min(1, "Email wajib diisi.").pipe(z.email("Format email tidak valid.")),
  password: z.string().min(1, "Kata sandi wajib diisi.").max(128, "Kata sandi terlalu panjang."),
});

export type LoginFormValues = z.infer<typeof loginFormSchema>;

export function loginErrorMessage(error: unknown): string {
  if (error && typeof error === "object" && "kind" in error) {
    switch (error.kind) {
      case "unauthorized":
        return "Email atau kata sandi salah.";
      case "rate-limited":
        return "Terlalu banyak percobaan masuk. Tunggu sebentar lalu coba lagi.";
      case "network":
        return "Tidak dapat terhubung ke server. Periksa koneksi Anda.";
      case "invalid-response":
        return "Respons server tidak dikenali. Hubungi Admin.";
      case "server":
        return "Server sedang bermasalah. Coba lagi beberapa saat lagi.";
      default:
        break;
    }
  }
  return "Tidak dapat masuk. Coba lagi.";
}
