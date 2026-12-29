import { Vector3 } from "scenerystack/dot";
import type { Node } from "scenerystack/scenery";
import { beforeEach, describe, expect, it } from "vitest";
import { PLATE_SEPARATION_RANGE, PLATE_WIDTH_RANGE } from "../../src/CapacitorLabConstants.js";
import { Capacitor } from "../../src/common/model/Capacitor.js";
import { MAX_PLATE_CHARGE } from "../../src/common/model/CLCalibration.js";
import { CLModelViewTransform3D } from "../../src/common/model/CLModelViewTransform3D.js";
import { createCustom, createGlass } from "../../src/common/model/DielectricMaterial.js";
import { Polarity } from "../../src/common/model/Polarity.js";
import { AIR_REGION, DIELECTRIC_REGION, PlateChargeNode } from "../../src/common/view/PlateChargeNode.js";
import { quiet } from "./harness.js";

const transform = new CLModelViewTransform3D();
const symbols = (node: Node): number => (node.children[0]?.children ?? []).length;
function setup(region: typeof AIR_REGION) {
  const capacitor = new Capacitor(
    new Vector3(0, 0, 0),
    PLATE_WIDTH_RANGE.defaultValue,
    PLATE_SEPARATION_RANGE.max,
    createCustom(),
    PLATE_WIDTH_RANGE.defaultValue / 2,
    transform,
  );
  const create = () => new PlateChargeNode(capacitor, transform, Polarity.POSITIVE, MAX_PLATE_CHARGE, region);
  return { capacitor, create, node: create() };
}
beforeEach(quiet);
describe("PlateChargeNode", () => {
  it("[basic] draws symbols when the plates are charged", () => {
    const { capacitor, create, node } = setup(DIELECTRIC_REGION);
    expect(symbols(node)).toBe(0);
    capacitor.plateVoltageProperty.value = 1.5;
    expect(symbols(node)).toBeGreaterThan(0);
    expect(symbols(node)).toBe(symbols(create()));
  });
  it.each([
    ["dielectric", DIELECTRIC_REGION],
    ["air", AIR_REGION],
  ] as const)("[target] the %s region's symbols follow everything its charge depends on", (_n, region) => {
    const { capacitor, create, node } = setup(region);
    const changes: [string, () => void][] = [
      ["voltage", () => capacitor.plateVoltageProperty.set(1.5)],
      ["separation", () => capacitor.plateSeparationProperty.set(PLATE_SEPARATION_RANGE.min)],
      ["dielectric constant", () => capacitor.dielectricMaterialProperty.value.dielectricConstantProperty.set(2)],
      ["material", () => capacitor.dielectricMaterialProperty.set(createGlass())],
      ["offset", () => capacitor.dielectricOffsetProperty.set(PLATE_WIDTH_RANGE.max / 4)],
    ];
    for (const [name, change] of changes) {
      change();
      expect(symbols(node), name).toBe(symbols(create()));
    }
  });
});
