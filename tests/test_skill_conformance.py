"""Skill-conformance probes: detection, comment stripping, carve-outs, warn/fail levels."""
import json
from pathlib import Path
import subprocess
import tempfile
import unittest

BATON = Path(__file__).resolve().parents[1]
SHAPED = {
    "shell-main", "shell-init", "shell-i18n", "shell-preferences", "shell-screens", "catalog-screens",
    "sim-config", "docs-readme", "docs-agents", "docs-credits", "test-floor",
}

PASSING = {
    "src/main.ts": 'import "./brand.js";\n',
    "src/demo/DemoScreen.ts": "export class DemoScreen {}\n",
    "src/demo/view/DemoScreenView.ts": (
        'import { VBox } from "scenerystack/scenery";\n'
        'import { Checkbox } from "scenerystack/sun";\n'
        'import { optionize } from "scenerystack/phet-core";\n'
        "export const box = new VBox({ accessibleHelpText: h });\n"
        "box.addAccessibleContextResponse(r);\n"
    ),
    "src/demo/view/DemoKeyboardHelpContent.ts": "export const s = new SliderControlsKeyboardHelpSection();\n",
    "src/preferences/demoQueryParameters.ts": "export const q = QueryStringMachine.getAll({});\n",
}


class SkillConformanceTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.sim = Path(self.directory.name) / "Demo"
        self.write(PASSING)

    def write(self, files):
        for rel, text in files.items():
            path = self.sim / rel
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text)

    def run_check(self, *flags):
        result = subprocess.run(
            ["node", str(BATON / "scripts/check-skill-conformance.mjs"), "--dir", str(self.sim), "--json", *flags],
            capture_output=True, text=True, check=False,
        )
        probes = {p["id"]: p for p in json.loads(result.stdout)[0]["probes"]}
        return result.returncode, probes

    def test_template_shaped_sim_follows_every_probe(self):
        # Shaped probes need a whole sim shell; tests/test_conformance.py covers them.
        code, probes = self.run_check()
        self.assertEqual(code, 0)
        self.assertEqual({p["status"] for i, p in probes.items() if i not in SHAPED}, {"follow", "n/a"})

    def test_enum_is_a_failing_gap(self):
        self.write({"src/demo/model/Mode.ts": "export enum Mode { A, B }\n"})
        code, probes = self.run_check()
        self.assertEqual(code, 1)
        self.assertEqual(probes["coding-conventions"]["status"], "gap")
        self.assertEqual(probes["coding-conventions"]["path"], "src/demo/model/Mode.ts")

    def test_pattern_inside_a_comment_is_not_a_hit(self):
        self.write({"src/demo/model/Notes.ts": "/** Never write `new Audio()` or `enum X {}` here. */\n// location.search\n"})
        code, probes = self.run_check()
        self.assertEqual(code, 0)
        self.assertEqual(probes["sound"]["status"], "n/a")

    def test_unused_strings_opt_in_and_path_scoped_exceptions(self):
        self.write({
            "src/i18n/strings_en.json": json.dumps({
                "lesson": {"finiteAnswer": "a", "hint": "b"},
                "other": {"staleAnswer": "c", "used": "d", "label": "e"},
            }),
            "src/view.ts": 'strings.usedStringProperty; lookup("other.label"); // hintStringProperty',
        })
        self.assertNotIn("unused-strings", self.run_check()[1])
        code, probes = self.run_check("--unused-strings", "--name", "LimitExplorer")
        self.assertEqual(code, 0)
        probe = probes["unused-strings"]
        self.assertEqual(probe["status"], "gap")
        self.assertEqual(probe["detail"], "2 possibly unused string keys — lesson.hint, other.staleAnswer")
        self.assertEqual(self.run_check("--unused-strings", "--strict")[0], 1)

    def test_shared_help_only_flags_screen_without_control(self):
        screen = ('import { Help } from "./DemoKeyboardHelpContent.js";\n'
                  'import { build } from "./controls.js";\n'
                  'export class %s extends Screen<Model, View> { help = new Help(); %s }')
        help_path = "src/demo/DemoKeyboardHelpContent.ts"
        dialog = ("export class Help extends TwoColumnKeyboardHelpContent { constructor() {"
                  "super([new ComboBoxKeyboardHelpSection()], [new BasicActionsKeyboardHelpSection()]); } }")
        self.write({
            "src/demo/DemoScreen.ts": screen % ("DemoScreen", "view = build();"),
            "src/demo/OtherScreen.ts": screen % ("OtherScreen", ""),
            "src/demo/controls.ts": 'export { build } from "./factory.js";',
            "src/demo/factory.ts": ("export function make() { return new ComboBox<Item>(); }\n"
                                    "export function build() { return make(); }"),
            help_path: dialog,
        })
        probe = self.run_check()[1]["keyboard-help-sections"]
        self.assertEqual(probe["path"], "src/demo/OtherScreen.ts")
        self.assertIn("OtherScreen: ComboBox", probe["detail"])
        self.assertNotIn("DemoScreen", probe["detail"])
        self.write({help_path: dialog.replace("new ComboBoxKeyboardHelpSection()",
                                              "...(options?.includeComboBox ? [new ComboBoxKeyboardHelpSection()] : [])")})
        self.assertEqual(self.run_check()[1]["keyboard-help-sections"]["status"], "follow")
        self.write({help_path: dialog.replace("new ComboBoxKeyboardHelpSection()", "")})
        self.assertIn("DemoScreen: ComboBox", self.run_check()[1]["keyboard-help-sections"]["detail"])

    def test_conditional_control_in_shared_view_needs_one_listing(self):
        screen = ('import { %s } from "./%s.js";\n'
                  'import { SharedView } from "./SharedView.js";\n'
                  'export class %sScreen extends Screen<Model, View> { help = new %s(); view = new SharedView(%s); }')
        dialog = ("export class %s extends TwoColumnKeyboardHelpContent { constructor() {"
                  "super([%s], [new BasicActionsKeyboardHelpSection()]); } }")
        self.write({
            "src/demo/DriveScreen.ts": screen % ("DriveHelp", "DriveKeyboardHelp", "Drive", "DriveHelp", "true"),
            "src/demo/AppliesScreen.ts": screen % ("AppliesHelp", "AppliesKeyboardHelp", "Applies", "AppliesHelp", "false"),
            "src/demo/DriveKeyboardHelp.ts": dialog % ("DriveHelp", "new TimeControlsKeyboardHelpSection()"),
            "src/demo/AppliesKeyboardHelp.ts": dialog % ("AppliesHelp", ""),
            "src/demo/SharedView.ts": (
                "export class SharedView { constructor(drive: boolean) {\n"
                "  if (drive) { this.time = new TimeControlNode(p, {}); } else { this.reveal = 1; }\n"
                "  this.children = [...(drive ? [new ComboBox(items, p)] : [])];\n"
                "} }"
            ),
        })
        probe = self.run_check()[1]["keyboard-help-sections"]
        # TimeControl: listed by Drive, so Applies need not list it. ComboBox: listed by neither.
        self.assertEqual(probe["status"], "gap")
        self.assertIn("ComboBox (built conditionally in a shared view", probe["detail"])
        self.assertNotIn("TimeControlNode", probe["detail"])
        self.write({"src/demo/DriveKeyboardHelp.ts": dialog % (
            "DriveHelp", "new TimeControlsKeyboardHelpSection(), new ComboBoxKeyboardHelpSection()")})
        self.assertEqual(self.run_check()[1]["keyboard-help-sections"]["status"], "follow")
        # An unconditional control in the shared view is still required on every screen.
        self.write({"src/demo/SharedView.ts": "export class SharedView { constructor() { this.s = new HSlider(p, r); } }"})
        self.assertIn("AppliesScreen: slider", self.run_check()[1]["keyboard-help-sections"]["detail"])

    def test_number_control_with_hidden_slider_is_not_a_slider(self):
        self.write({
            "src/demo/DemoScreen.ts": (
                'import { Help } from "./view/DemoKeyboardHelpContent.js";\n'
                'import { OPTIONS } from "./options.js";\n'
                "class DemoScreen extends Screen<Model, View> { help = new Help(); "
                "c = new NumberControl(t, p, r, { ...OPTIONS, delta: 1 }); }"
            ),
            "src/demo/options.ts": "export const OPTIONS = { arrowButtonOptions: { scale: 1 }, sliderOptions: { visible: false } };",
            "src/demo/view/DemoKeyboardHelpContent.ts": (
                "export class Help extends TwoColumnKeyboardHelpContent { constructor() {"
                "super([], [new BasicActionsKeyboardHelpSection()]); } }"
            ),
        })
        self.assertEqual(self.run_check()[1]["keyboard-help-sections"]["status"], "follow")
        self.write({"src/demo/options.ts": "export const OPTIONS = { sliderOptions: { visible: true } };"})
        self.assertIn("DemoScreen: slider", self.run_check()[1]["keyboard-help-sections"]["detail"])

    def test_alternative_controls_justify_stock_help(self):
        self.write({
            "src/demo/DemoScreen.ts": (
                'import { Help } from "./view/DemoKeyboardHelpContent.js";\n'
                "class DemoScreen extends Screen<Model, View> { help = new Help(); "
                "picker = new NumberPicker(); marker = AccessibleSlider(Node, 0); }"
            ),
            "src/demo/view/DemoKeyboardHelpContent.ts": (
                "export class Help extends TwoColumnKeyboardHelpContent { constructor() {"
                "super([new SpinnerControlsKeyboardHelpSection(), new SliderControlsKeyboardHelpSection()],"
                " [new BasicActionsKeyboardHelpSection()]); } }"
            ),
        })
        self.assertEqual(self.run_check()[1]["keyboard-help-sections"]["status"], "follow")

    def test_keyboard_help_stub_is_a_gap(self):
        self.write({"src/demo/view/DemoKeyboardHelpContent.ts": "export const s = new BasicActionsKeyboardHelpSection();\n"})
        code, probes = self.run_check()
        self.assertEqual(code, 0)
        self.assertEqual(probes["keyboard-help-dialog"]["status"], "gap")

    def test_help_extending_a_shared_package_base_reads_the_base(self):
        self.write({
            "src/demo/DemoScreen.ts": (
                'import { DemoKeyboardHelpContent } from "./view/DemoKeyboardHelpContent.js";\n'
                'import { DemoScreenView } from "./view/DemoScreenView.js";\n'
                "export class DemoScreen extends Screen<M, V> { c = () => new DemoScreenView(); "
                "h = () => new DemoKeyboardHelpContent(); }\n"
            ),
            "src/demo/view/DemoScreenView.ts": (
                'import { VideoScreenView } from "@openlyceum/keystone/video/view/VideoScreenView.js";\n'
                "export class DemoScreenView extends VideoScreenView {}\n"
            ),
            "src/demo/view/DemoKeyboardHelpContent.ts": (
                'import { VideoKeyboardHelpContent } from "@openlyceum/keystone/video/view/VideoKeyboardHelpContent.js";\n'
                "export class DemoKeyboardHelpContent extends VideoKeyboardHelpContent {}\n"
            ),
        })
        code, probes = self.run_check()
        self.assertEqual(probes["keyboard-help-dialog"]["status"], "gap")
        self.assertIn("DemoScreen: BasicActions", probes["keyboard-help-sections"]["detail"])
        self.write({
            "node_modules/@openlyceum/keystone/src/video/view/VideoKeyboardHelpContent.ts": (
                "export class VideoKeyboardHelpContent extends TwoColumnKeyboardHelpContent {\n"
                "  constructor() { super([new SliderControlsKeyboardHelpSection()], "
                "[new BasicActionsKeyboardHelpSection()]); }\n}\n"
            ),
            "node_modules/@openlyceum/keystone/src/video/view/VideoScreenView.ts": (
                "export class VideoScreenView { s = new HSlider(p, r); }\n"
            ),
        })
        code, probes = self.run_check()
        self.assertEqual(probes["keyboard-help-dialog"]["status"], "follow")
        self.assertEqual(probes["keyboard-help-sections"]["status"], "follow")

    def test_model_view_transform_in_model_is_a_gap(self):
        self.write({"src/demo/model/DemoModel.ts": "export const t = ModelViewTransform2.createIdentity();\n"})
        _, probes = self.run_check()
        self.assertEqual(probes["model-view-transform"]["status"], "gap")

    def test_warn_probe_reports_without_failing_unless_strict(self):
        self.write({"src/demo/view/HandleNode.ts": "export const d = new DragListener({});\n"})
        code, probes = self.run_check()
        self.assertEqual(probes["drag-listener"]["status"], "gap")
        self.assertEqual(code, 0)
        self.assertEqual(self.run_check("--strict")[0], 1)

    def test_missing_common_api_patterns_are_advisory(self):
        self.write({"src/demo/view/DemoScreenView.ts": "export class DemoScreenView {}\n"})
        code, probes = self.run_check()
        self.assertEqual(code, 0)
        for name in ("optionize", "layout", "ui-controls"):
            with self.subTest(probe=name):
                self.assertEqual(probes[name]["status"], "gap")
                self.assertEqual(probes[name]["level"], "warn")
        self.assertEqual(self.run_check("--strict")[0], 1)

    def test_keyboard_drag_satisfies_drag_listener(self):
        self.write({"src/demo/view/HandleNode.ts": "new DragListener({});\nnew KeyboardDragListener({});\n"})
        _, probes = self.run_check()
        self.assertEqual(probes["drag-listener"]["status"], "follow")

    def test_carve_out_bullet_approves_a_gap(self):
        self.write({
            "src/demo/model/Mode.ts": "export enum Mode { A, B }\n",
            "AGENTS.md": "# Demo\n\n## Compliance carve-outs\n\n- `skill:coding-conventions`: generated enum\n",
        })
        code, probes = self.run_check()
        self.assertEqual(code, 0)
        self.assertEqual(probes["coding-conventions"]["status"], "carved-out")

    def test_prose_mention_is_not_a_carve_out(self):
        self.write({
            "src/demo/model/Mode.ts": "export enum Mode { A, B }\n",
            "AGENTS.md": "## Compliance carve-outs\n\nWe once discussed `skill:coding-conventions` here.\n",
        })
        self.assertEqual(self.run_check()[0], 1)

    def test_sound_manager_requires_supports_sound(self):
        self.write({"src/demo/view/Sounds.ts": "soundManager.addSoundGenerator(x);\n", "src/init.ts": "export {};\n"})
        code, probes = self.run_check()
        self.assertEqual(code, 0)
        self.assertEqual(probes["sound"]["status"], "gap")
        self.write({"src/init.ts": "init({ supportsSound: true });\n"})
        self.assertEqual(self.run_check()[1]["sound"]["status"], "follow")


    def test_pointer_only_note_satisfies_drag_listener(self):
        self.write({"src/demo/view/HandleNode.ts": "// Pointer-only: the slider owns the arrows.\nnew DragListener({});\n"})
        _, probes = self.run_check()
        self.assertEqual(probes["drag-listener"]["status"], "follow")

    def test_keyboard_drag_elsewhere_does_not_cover_a_bare_file(self):
        self.write({
            "src/demo/view/HandleNode.ts": "new RichDragListener({});\n",
            "src/demo/view/FieldNode.ts": "new DragListener({});\n",
        })
        _, probes = self.run_check()
        self.assertEqual(probes["drag-listener"]["status"], "gap")
        self.assertEqual(probes["drag-listener"]["path"], "src/demo/view/FieldNode.ts")

    def test_offscreen_canvas_painted_through_scenery_is_allowed(self):
        self.write({"src/demo/view/HeatmapNode.ts": (
            'const buffer = document.createElement("canvas");\n'
            'const context = buffer.getContext("2d");\n'
            "export const image = new Image(buffer);\n"
        )})
        _, probes = self.run_check()
        self.assertEqual(probes["custom-drawing"]["status"], "follow")

    def test_canvas_shown_through_a_dom_node_is_a_gap(self):
        self.write({"src/demo/view/LensNode.ts": (
            'const lensCanvas = document.createElement("canvas");\n'
            "export const node = new DOM(lensCanvas);\n"
        )})
        _, probes = self.run_check()
        self.assertEqual(probes["custom-drawing"]["status"], "gap")

    def test_screen_name_required_even_for_single_screen(self):
        self.write({
            "src/main.ts": 'import "./brand.js";\nnew DemoScreen({ tandem: t });\n',
            "src/demo/DemoScreen.ts": "export class DemoScreen extends Screen<M, V> {}\n",
        })
        code, probes = self.run_check()
        self.assertEqual(code, 1)
        self.assertEqual(probes["screen-name"]["status"], "gap")
        self.assertEqual(probes["screen-name"]["level"], "fail")

        self.write({
            "src/main.ts": 'import "./brand.js";\nnew DemoScreen({ name: s, tandem: t });\n',
        })
        code, probes = self.run_check()
        self.assertEqual(code, 0)
        self.assertEqual(probes["screen-name"]["status"], "follow")

    def test_screen_name_can_be_supplied_by_screen_subclass_or_parent(self):
        self.write({
            "src/main.ts": 'import "./brand.js";\nnew ChildScreen({ tandem: t });\n',
            "src/common/BaseScreen.ts": "export class BaseScreen extends Screen<M, V> { constructor() { super(m, v, { name: s }); } }\n",
            "src/demo/ChildScreen.ts": "export class ChildScreen extends BaseScreen {}\n",
        })
        code, probes = self.run_check()
        self.assertEqual(code, 0)
        self.assertEqual(probes["screen-name"]["status"], "follow")

    def test_accessible_context_response_is_advisory_and_accepts_all_context_apis(self):
        self.write({
            "src/demo/view/DemoScreenView.ts": (
                'import { VBox } from "scenerystack/scenery";\n'
                'import { Checkbox } from "scenerystack/sun";\n'
                'import { optionize } from "scenerystack/phet-core";\n'
                "// addAccessibleContextResponse in comment does not count\n"
                "export const box = new VBox({ accessibleHelpText: h });\n"
                "box.addAccessibleObjectResponse(v);\n"
            ),
        })
        code, probes = self.run_check()
        self.assertEqual(code, 0)
        self.assertEqual(probes["accessible-context-response"]["status"], "gap")
        self.assertEqual(probes["accessible-context-response"]["level"], "warn")
        self.assertEqual(self.run_check("--strict")[0], 1)

        for snippet in (
            "box.addAccessibleContextResponse(r);\n",
            "box.addAccessibleResponse(r);\n",
            "new Checkbox(p, c, { accessibleContextResponseChecked: r });\n",
            "new Slider(p, range, { pdomCreateContextResponseAlert: () => r });\n",
        ):
            with self.subTest(snippet=snippet.strip()):
                self.write({"src/demo/view/Responds.ts": snippet})
                _, probes = self.run_check()
                self.assertEqual(probes["accessible-context-response"]["status"], "follow")

    def test_accessible_help_text_is_advisory_and_ignores_behavior_option(self):
        self.write({
            "src/demo/view/DemoScreenView.ts": (
                'import { VBox } from "scenerystack/scenery";\n'
                'import { Checkbox } from "scenerystack/sun";\n'
                'import { optionize } from "scenerystack/phet-core";\n'
                "// accessibleHelpText in comment does not count\n"
                "export const box = new VBox({ accessibleHelpTextBehavior: fn });\n"
                "box.addAccessibleContextResponse(r);\n"
            ),
        })
        code, probes = self.run_check()
        self.assertEqual(code, 0)
        self.assertEqual(probes["accessible-help-text"]["status"], "gap")
        self.assertEqual(probes["accessible-help-text"]["level"], "warn")
        self.assertEqual(self.run_check("--strict")[0], 1)

        for snippet in (
            "export const n = new Node({ accessibleHelpText: h });\n",
            "n.setAccessibleHelpText(h);\n",
            "export const z = new ZoomButtonGroup(p, { accessibleHelpTextZoomIn: h });\n",
        ):
            with self.subTest(snippet=snippet.strip()):
                self.write({"src/demo/view/Help.ts": snippet})
                _, probes = self.run_check()
                self.assertEqual(probes["accessible-help-text"]["status"], "follow")

if __name__ == "__main__":
    unittest.main()
