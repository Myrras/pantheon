"""python3 -m unittest discover -s ci/scripts -p '*_test.py' (from the repo root)"""

import unittest

import monorepo as m


class Affected(unittest.TestCase):
    def test_only_the_changed_apps(self):
        files = ["apps/selene/src/App.tsx", "apps/podium/README.md"]
        self.assertEqual(m.affected(files), ["podium", "selene"])

    def test_shared_files_hit_every_app(self):
        for f in ["packages/config/eslint.js", "pnpm-lock.yaml", "ci/common.just", ".github/workflows/ci.yml"]:
            self.assertEqual(m.affected([f]), list(m.APPS), f)

    def test_root_docs_hit_none(self):
        self.assertEqual(m.affected(["README.md", "CLAUDE.md", ".github/CODEOWNERS"]), [])


class PrErrors(unittest.TestCase):
    def test_label_and_entry_belong_together(self):
        self.assertEqual(m.pr_errors(["podium:minor", "app:podium", "windows"], ["podium"]), [])
        self.assertEqual(m.pr_errors(["podium:patch", "selene:major"], ["podium", "selene"]), [])
        self.assertIn("needs an entry", m.pr_errors(["podium:patch"], [])[0])
        self.assertIn("so add selene:patch", m.pr_errors(["podium:patch"], ["podium", "selene"])[0])

    def test_one_label_per_app(self):
        self.assertIn("more than one", m.pr_errors(["iris:patch", "iris:minor"], ["iris"])[0])

    def test_no_release(self):
        self.assertEqual(m.pr_errors(["no-release"], []), [])
        self.assertEqual(len(m.pr_errors(["no-release"], ["podium"])), 1)
        self.assertEqual(len(m.pr_errors(["no-release", "argus:patch"], ["argus"])), 1)
        self.assertEqual(len(m.pr_errors(["app:argus"], [])), 1)


class NextVersion(unittest.TestCase):
    def test_highest_label_of_this_app_wins(self):
        labels = ["podium:patch", "podium:minor", "selene:major"]
        self.assertEqual(m.next_version("podium", "3.8.4", labels), "3.9.0")
        self.assertEqual(m.next_version("selene", "1.6.2", labels), "2.0.0")
        self.assertEqual(m.next_version("iris", "1.2.1", labels), "1.2.2")


if __name__ == "__main__":
    unittest.main()
