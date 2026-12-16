import test from "node:test"; import assert from "node:assert/strict";
import { urgency, validateOrder, isDate, isTime, period, HttpError } from "../lib/domain.mjs";
const cfg = { red: 1, orange: 3, yellow: 7 }, T = "2026-12-15", o = (deadline, status = "pendente") => ({ deadline, status });
test("urgência por faixa, atrasada e concluída", () => {
  assert.equal(urgency(o("2026-12-10"), cfg, T), "red"); assert.equal(urgency(o("2026-12-16"), cfg, T), "red");
  assert.equal(urgency(o("2026-12-18"), cfg, T), "orange"); assert.equal(urgency(o("2026-12-22"), cfg, T), "yellow");
  assert.equal(urgency(o("2026-12-23"), cfg, T), "green"); assert.equal(urgency(o("2026-12-10", "concluido"), cfg, T), null);
});
test("datas e horas inválidas", () => { assert.ok(isDate("2026-02-28")); assert.ok(!isDate("2026-02-31")); assert.ok(!isDate("15/12/2026")); assert.ok(isTime("09:30")); assert.ok(!isTime("24:00")); assert.ok(!isTime("9:30")); });
test("período manhã/tarde", () => { assert.equal(period("11:59"), "manha"); assert.equal(period("12:00"), "tarde"); });
test("validação de OS", () => {
  const ok = { description: " Teste ", deadline: "2026-12-30", adhesive: "verniz", cut: "com", quantity: "2", value: "10.5" };
  assert.deepEqual(validateOrder(ok), { description: "Teste", quantity: 2, value: 10.5, deadline: "2026-12-30", location: "", adhesive: "verniz", cut: "com", notes: "", priority: "media" });
  for (const bad of [{ description: "" }, { adhesive: "tinta" }, { cut: "talvez" }, { deadline: "2026-02-31" }, { quantity: -1 }, { value: -5 }, { value: "abc" }, { priority: "critica" }])
    assert.throws(() => validateOrder({ ...ok, ...bad }), HttpError);
});
test("prioridade: níveis válidos, padrão e preservação", () => {
  const ok = { description: "x", deadline: "2026-12-30", adhesive: "nenhum", cut: "sem" };
  for (const p of ["urgente", "media", "baixa"]) assert.equal(validateOrder({ ...ok, priority: p }).priority, p);
  assert.equal(validateOrder(ok).priority, "media");            // padrão ao criar
  assert.equal(validateOrder(ok, "baixa").priority, "baixa");   // sem "priority" no corpo, mantém a atual (edição)
  assert.equal(validateOrder({ ...ok, priority: "" }, "urgente").priority, "urgente");
});
