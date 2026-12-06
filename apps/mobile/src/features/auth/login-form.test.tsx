import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { LoginForm } from "@/features/auth/login-form";

describe("LoginForm", () => {
  it("shows Indonesian validation errors and does not submit empty fields", async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    await render(<LoginForm onSubmit={onSubmit} />);

    await fireEvent.press(screen.getByRole("button", { name: "Masuk" }));

    expect(await screen.findByText("Email wajib diisi.")).toBeOnTheScreen();
    expect(screen.getByText("Kata sandi wajib diisi.")).toBeOnTheScreen();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("rejects an invalid email format", async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    await render(<LoginForm onSubmit={onSubmit} />);

    await fireEvent.changeText(screen.getByLabelText("Email"), "bukan-email");
    await fireEvent.changeText(screen.getByLabelText("Kata sandi"), "sandi-uji-panjang");
    await fireEvent.press(screen.getByRole("button", { name: "Masuk" }));

    expect(await screen.findByText("Format email tidak valid.")).toBeOnTheScreen();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("submits trimmed credentials and exposes a loading state", async () => {
    const pending = Promise.withResolvers<void>();
    const onSubmit = jest.fn(() => pending.promise);
    await render(<LoginForm onSubmit={onSubmit} />);

    await fireEvent.changeText(screen.getByLabelText("Email"), "  operator@example.com  ");
    await fireEvent.changeText(screen.getByLabelText("Kata sandi"), "sandi-uji-panjang");
    await fireEvent.press(screen.getByRole("button", { name: "Masuk" }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        email: "operator@example.com",
        password: "sandi-uji-panjang",
      }),
    );
    await waitFor(() => expect(screen.getByText("Memproses…")).toBeOnTheScreen());

    pending.resolve();
    await waitFor(() => expect(screen.getByText("Masuk")).toBeOnTheScreen());
  });
});
