import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { HelmetProvider } from "@dr.pogodin/react-helmet";
import { MemoryRouter } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import { shadowPractices, shadowLibraryPath } from "@/lib/shadow-work";
import ShadowWorkPage from "./shadow-work";

const lookup = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/auth-client", () => ({ useSession: lookup }));
const page = () => (
  <HelmetProvider>
    <MemoryRouter>
      <ShadowWorkPage />
    </MemoryRouter>
  </HelmetProvider>
);
const click = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("shows the branded wordmark as the accessible page heading", () => {
  lookup.mockReturnValue({ user: null });
  render(page());
  const heading = screen.getByRole("heading", { level: 1, name: "Shadow Work" });
  const image = screen.getByRole("img", { name: "Shadow Work" });
  expect(heading).toContainElement(image);
  expect(image).toHaveAttribute("width", "960");
  expect(image).toHaveAttribute("height", "320");
  expect(screen.getByText(/Get curious about the parts of yourself/)).toBeVisible();
});

it.each(shadowPractices)(
  "lets a visitor reflect on $title without creating a record",
  (practice) => {
    lookup.mockReturnValue({ user: null });
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    render(page());
    expect(screen.queryByRole("link", { name: /dream/i })).toBeNull();
  click(new RegExp(practice.title));
    for (let index = 0; index < practice.questions.length; index++) {
      expect(
        screen.getByRole("heading", { name: practice.questions[index] }),
      ).toHaveFocus();
      expect(screen.queryByRole("textbox")).toBeNull();
      click("Give me a starting line");
      expect(
        screen.getByText("“" + practice.starters[index] + "”"),
      ).toBeVisible();
      click(index === 2 ? "Wrap up" : "Next question");
    }
    click("Finish reflection");
    click("Choose another practice");
    expect(
      screen.getByRole("heading", { name: "What’s on your mind?" }),
    ).toHaveFocus();
    expect(fetch).not.toHaveBeenCalled();
  },
);

it("preserves a paused draft, skips unanswered questions, and retries a save with the same request ID", async () => {
  lookup.mockReturnValue({ user: { id: "reader" } });
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(Error())
    .mockResolvedValueOnce(Response.json({ id: 19 }));
  vi.stubGlobal("fetch", fetch);
  render(page());
  click(/When yes costs you/);
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "  I said yes too quickly.  " },
  });
  click("Pause");
  expect(screen.queryByRole("textbox")).toBeNull();
  click("Return to reflection");
  expect(screen.getByRole("textbox")).toHaveValue(
    "  I said yes too quickly.  ",
  );
  click("Next question");
  click("Pause");
  click("Wrap up now");
  expect(fetch).not.toHaveBeenCalled();
  click("Save to my Grimoire");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Your words are still here",
  );
  click("Save to my Grimoire");
  expect(
    await screen.findByRole("link", { name: "Read my reflections" }),
  ).toHaveAttribute("href", shadowLibraryPath);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fetch.mock.calls[0]).toEqual(fetch.mock.calls[1]);
  const [url, request] = fetch.mock.calls[0];
  expect(url).toBe("/api/grimoire");
  expect(JSON.parse(request.body)).toMatchObject({
    authorId: "reader",
    type: "shadow-work",
    title: "When yes costs you",
    content: shadowPractices[0].questions[0] + "\nI said yes too quickly.",
  });
});

it("removes private words when the account changes and allows finishing without saving", () => {
  lookup.mockReturnValue({ user: { id: "first" } });
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const view = render(page());
  click(/When yes costs you/);
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "An unsaved thought" },
  });
  lookup.mockReturnValue({ user: { id: "second" } });
  view.rerender(page());
  click(/When yes costs you/);
  expect(screen.getByRole("textbox")).toHaveValue("");
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "My own reflection" },
  });
  click("Pause");
  click("Wrap up now");
  click("Finish without saving");
  expect(
    screen.getByRole("heading", { name: "A moment to close" }),
  ).toBeVisible();
  expect(fetch).not.toHaveBeenCalled();
});
