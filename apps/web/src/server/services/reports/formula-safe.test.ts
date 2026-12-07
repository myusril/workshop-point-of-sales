import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import {
  preventFormulaInjection,
  setDateCell,
  setMoneyCell,
  setQuantityCell,
  setTextCell,
  setTimestampCell,
} from "./formula-safe";

describe("preventFormulaInjection", () => {
  it("prefixes one apostrophe before risky strings", () => {
    const payloads = [
      '=HYPERLINK("http://example.com","x")',
      "+cmd|' /C calc'!A0",
      "-1+1",
      "@SUM(A1:A2)",
      " =SUM(A1)",
      "\t+cmd",
      "\n@SUM",
      "\u0000=1+1",
      "\u007f-1",
    ];
    for (const payload of payloads) {
      expect(preventFormulaInjection(payload)).toBe(`'${payload}`);
    }
  });

  it("leaves plain text and already-quoted strings untouched", () => {
    expect(preventFormulaInjection("Oli Mesin")).toBe("Oli Mesin");
    expect(preventFormulaInjection("'=SUM(A1)")).toBe("'=SUM(A1)");
    expect(preventFormulaInjection("a=b")).toBe("a=b");
  });
});

describe("formula-safe cell writers", () => {
  const worksheet = new ExcelJS.Workbook().addWorksheet("test");

  it("writes risky text as a literal string, never a formula", () => {
    const cell = worksheet.getCell("A1");
    setTextCell(cell, '=HYPERLINK("http://example.com")');
    expect(cell.value).toBe('\'=HYPERLINK("http://example.com")');
    expect(cell.formula).toBeUndefined();
    expect(cell.type).not.toBe(ExcelJS.ValueType.Formula);
  });

  it("writes money and quantities as native numbers", () => {
    const moneyCell = worksheet.getCell("B1");
    setMoneyCell(moneyCell, "1250000.50");
    expect(moneyCell.value).toBe(1250000.5);
    expect(moneyCell.numFmt).toBe("#,##0.00");

    const quantityCell = worksheet.getCell("C1");
    setQuantityCell(quantityCell, "2.500");
    expect(quantityCell.value).toBe(2.5);
    expect(quantityCell.numFmt).toBe("#,##0.000");
  });

  it("writes date-only cells as UTC calendar dates and timestamps as Jakarta wall clock", () => {
    const dateCell = worksheet.getCell("D1");
    setDateCell(dateCell, "2026-12-07");
    expect(dateCell.value).toEqual(new Date(Date.UTC(2026, 11, 7)));
    expect(dateCell.numFmt).toBe("dd mmm yyyy");

    const timestampCell = worksheet.getCell("E1");
    setTimestampCell(timestampCell, "2026-12-07T17:30:00.000Z");
    expect(timestampCell.value).toEqual(new Date(Date.UTC(2026, 11, 8, 0, 30)));
    expect(timestampCell.numFmt).toBe("dd mmm yyyy hh:mm");
  });

  it("leaves blank cells empty and rejects non-finite money", () => {
    const cell = worksheet.getCell("F1");
    setMoneyCell(cell, null);
    expect(cell.value).toBeNull();
    expect(() => setMoneyCell(cell, "not-a-number")).toThrow();
  });
});
