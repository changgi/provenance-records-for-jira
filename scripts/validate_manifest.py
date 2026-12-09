#!/usr/bin/env python3
"""
Validates manifest.yml against the parts of the Forge manifest reference this app
relies on. Runs in CI and locally (`python3 scripts/validate_manifest.py`), so a
broken reference fails here rather than at `forge deploy` on the user's machine.

Checked rules (developer.atlassian.com/platform/forge/manifest-reference):
  * app, modules, permissions present; app.id is an app ARI; runtime name valid
  * every rovo:mcp tool names an existing action; <= 50 tools; MCP name <= 30 chars
  * every action references an existing function and a real handler file
  * input types are string|integer|number|boolean; actionVerb is one of the five
  * rovo:mcp / rovo:skill present => app.rovo present, tag <= 8, description <= 100,
    combined keyword length <= 50
  * rovo:skill source.dir exists, SKILL.md frontmatter name matches the folder,
    name <= 55 chars, description >= 50 chars
  * rovo:agent name <= 30, referenced actions and skills exist
  * resources referenced by modules exist on disk
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = ROOT / "manifest.yml"
KEY_RE = re.compile(r"^[a-zA-Z0-9_-]+$")
VALID_VERBS = {"GET", "CREATE", "UPDATE", "DELETE", "TRIGGER"}
VALID_TYPES = {"string", "integer", "number", "boolean"}
VALID_RUNTIMES = {"nodejs24.x", "nodejs22.x", "nodejs20.x"}

errors: list[str] = []
warnings: list[str] = []


def check(condition: bool, message: str) -> None:
    if not condition:
        errors.append(message)


def main() -> int:
    manifest = yaml.safe_load(MANIFEST.read_text())
    for section in ("app", "modules", "permissions"):
        check(section in manifest, f"missing top-level '{section}'")

    app = manifest.get("app", {})
    check(str(app.get("id", "")).startswith("ari:cloud:ecosystem::app/"), "app.id must be an app ARI (run `forge register`)")
    runtime = app.get("runtime", {}).get("name")
    check(runtime in VALID_RUNTIMES, f"app.runtime.name '{runtime}' is not a supported runtime ({sorted(VALID_RUNTIMES)})")

    modules = manifest.get("modules", {})
    # `function` and `resources` are top-level keys in the Forge manifest, not modules.
    functions = {fn["key"]: fn for fn in manifest.get("function", [])}
    actions = {action["key"]: action for action in modules.get("action", [])}

    # functions -> handler files
    for key, fn in functions.items():
        handler = fn.get("handler", "")
        check(bool(handler), f"function {key} has no handler")
        if "." in handler:
            file_part, _, export = handler.rpartition(".")
            # Forge resolves handler paths from the app's src/ directory, so a
            # handler of "tools/index.searchRetentionSchedule" lives at
            # src/tools/index.js. Root-relative paths are accepted too.
            candidates = [
                ROOT / "src" / f"{file_part}.js",
                ROOT / "src" / f"{file_part}.jsx",
                ROOT / "src" / f"{file_part}/index.js",
                ROOT / f"{file_part}.js",
                ROOT / f"{file_part}.jsx",
                ROOT / f"{file_part}/index.js",
            ]
            found = next((c for c in candidates if c.exists()), None)
            check(found is not None, f"function {key}: handler file '{file_part}' not found")
            check(bool(export), f"function {key}: handler must be '<file>.<export>'")
            if found is not None and export:
                source = found.read_text()
                export_re = re.compile(rf"export\s+(?:async\s+)?(?:function\s+{export}\b|(?:const|let|var)\s+{export}\b)")
                reexport_re = re.compile(rf"export\s*\{{[^}}]*\b{export}\b[^}}]*\}}")
                check(
                    bool(export_re.search(source) or reexport_re.search(source)),
                    f"function {key}: '{export}' is not exported from '{file_part}'",
                )

    # actions
    for key, action in actions.items():
        check(bool(KEY_RE.match(key)), f"action key '{key}' must match {KEY_RE.pattern}")
        check(action.get("function") in functions, f"action {key} references unknown function '{action.get('function')}'")
        check(action.get("actionVerb") in VALID_VERBS, f"action {key}: actionVerb '{action.get('actionVerb')}' invalid")
        check(bool(action.get("description")), f"action {key}: description is required (the agent reads it)")
        inputs = action.get("inputs")
        check(isinstance(inputs, dict), f"action {key}: inputs must be a mapping")
        for name, spec in (inputs or {}).items():
            check(spec.get("type") in VALID_TYPES, f"action {key}.{name}: type '{spec.get('type')}' invalid")
            check("required" in spec, f"action {key}.{name}: 'required' is mandatory")
            check(bool(spec.get("title")), f"action {key}.{name}: title is mandatory")

    # resources
    resources = {resource["key"]: resource for resource in manifest.get("resources", [])}
    for key, resource in resources.items():
        check((ROOT / resource["path"]).exists(), f"resource {key}: path '{resource['path']}' not found")
    for module_type in ("jira:issuePanel", "jira:globalPage"):
        for module in modules.get(module_type, []):
            check(module.get("resource") in resources, f"{module_type}.{module.get('key')}: unknown resource '{module.get('resource')}'")
            check(module.get("render") == "native", f"{module_type}.{module.get('key')}: UI Kit modules need render: native")
            check(module.get("resolver", {}).get("function") in functions, f"{module_type}.{module.get('key')}: resolver function missing")

    # rovo:mcp
    mcp_modules = modules.get("rovo:mcp", [])
    check(len(mcp_modules) <= 1, "an app can define at most one rovo:mcp module")
    for mcp in mcp_modules:
        check(len(mcp.get("name", "")) <= 30, "rovo:mcp name must be 30 characters or fewer")
        tools = mcp.get("tools", [])
        check(0 < len(tools) <= 50, "rovo:mcp must list 1-50 tools")
        for tool in tools:
            check(tool in actions, f"rovo:mcp tool '{tool}' is not a defined action")
            check(len(tool) < 64, f"tool key '{tool}' must be under 64 characters")
        check(len(set(tools)) == len(tools), "rovo:mcp tool list has duplicates")

    # app.rovo metadata
    needs_rovo = bool(mcp_modules) or bool(modules.get("rovo:skill"))
    rovo = app.get("rovo")
    if needs_rovo:
        check(isinstance(rovo, dict), "app.rovo metadata is required when rovo:mcp or rovo:skill is defined")
    if isinstance(rovo, dict):
        check(len(str(rovo.get("tag", ""))) <= 8, "app.rovo.tag must be 8 characters or fewer")
        check(len(str(rovo.get("description", ""))) <= 100, "app.rovo.description must be 100 characters or fewer")
        keywords = rovo.get("keywords") or []
        check(isinstance(keywords, list) and keywords, "app.rovo.keywords must be a non-empty list")
        check(sum(len(str(k)) for k in keywords) <= 50, "app.rovo.keywords combined length must be 50 characters or fewer")

    # rovo:skill
    skills = {skill["key"]: skill for skill in modules.get("rovo:skill", [])}
    for key, skill in skills.items():
        directory = Path(skill.get("source", {}).get("dir", ""))
        skill_md = ROOT / directory / "SKILL.md"
        check(skill_md.exists(), f"rovo:skill {key}: SKILL.md not found at {skill_md}")
        if skill_md.exists():
            text = skill_md.read_text()
            match = re.match(r"^---\n(.*?)\n---\n", text, re.S)
            check(bool(match), f"rovo:skill {key}: SKILL.md needs YAML frontmatter")
            if match:
                front = yaml.safe_load(match.group(1))
                name = str(front.get("name", ""))
                check(name == directory.name, f"rovo:skill {key}: frontmatter name '{name}' must equal folder '{directory.name}'")
                check(len(name) <= 55, f"rovo:skill {key}: name must be 55 characters or fewer")
                check(bool(re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", name)), f"rovo:skill {key}: name must be lowercase words joined by single hyphens")
                description = str(front.get("description", ""))
                check(50 <= len(description) <= 1024, f"rovo:skill {key}: description must be 50-1024 characters")
                allowed = str(front.get("allowed-tools", "")).split()
                declared = set((skill.get("dependencies") or {}).get("tools") or [])
                if allowed:
                    check(declared <= set(allowed), f"rovo:skill {key}: allowed-tools must include every dependency tool")
                for tool in declared:
                    check(tool in actions, f"rovo:skill {key}: dependency tool '{tool}' is not a defined action")

    # rovo:agent
    for agent in modules.get("rovo:agent", []):
        check(len(agent.get("name", "")) <= 30, "rovo:agent name must be 30 characters or fewer")
        check(bool(agent.get("prompt")), "rovo:agent needs a prompt")
        for action in agent.get("actions", []) or []:
            check(action in actions, f"rovo:agent {agent.get('key')}: unknown action '{action}'")
        for skill in agent.get("skills", []) or []:
            check(skill in skills, f"rovo:agent {agent.get('key')}: unknown skill '{skill}'")

    # permissions
    scopes = set((manifest.get("permissions") or {}).get("scopes") or [])
    for needed in ("read:jira-work", "write:jira-work", "storage:app"):
        if needed not in scopes:
            warnings.append(f"scope '{needed}' is not declared but the code may need it")

    if warnings:
        for warning in warnings:
            print(f"warning: {warning}")
    if errors:
        for error in errors:
            print(f"error: {error}")
        print(f"\nFAILED with {len(errors)} error(s)")
        return 1

    counts = ", ".join(f"{len(modules.get(m, []))} {m}" for m in sorted(modules) if modules.get(m))
    print(f"manifest ok — {counts}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
