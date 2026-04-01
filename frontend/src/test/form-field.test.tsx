import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { FormField } from "@/components/ui/form-field";

describe("FormField", () => {
  it("renders label and children", () => {
    render(
      <FormField label="Email">
        <input data-testid="input" />
      </FormField>,
    );
    expect(screen.getByText("Email")).toBeInTheDocument();
    expect(screen.getByTestId("input")).toBeInTheDocument();
  });

  it("shows error message when provided", () => {
    render(
      <FormField label="Email" error="Email is required">
        <input />
      </FormField>,
    );
    expect(screen.getByText("Email is required")).toBeInTheDocument();
  });

  it("does not show error when not provided", () => {
    render(
      <FormField label="Email">
        <input />
      </FormField>,
    );
    expect(screen.queryByText("Email is required")).not.toBeInTheDocument();
  });

  it("shows required indicator", () => {
    render(
      <FormField label="Name" required>
        <input />
      </FormField>,
    );
    expect(screen.getByText("*")).toBeInTheDocument();
  });
});
