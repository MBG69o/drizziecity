#!/usr/bin/env python3
"""Executa o cenario de tests/harness.cpp no servidor open.mp real, com e sem o plugin.

uso: run.py <pasta Server do open.mp> <pawncc> <pasta de build com os .so>
"""
import json
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

HERE = pathlib.Path(__file__).resolve().parent
LEVEL2 = ["damage_range", "rapid_fire", "vehicle_warp", "tuning", "money", "weapon",
          "armour", "health", "teleport", "speed", "jetpack"]

# caso: (sem o plugin, com o plugin). None = nao conferir.
EXPECTED = {
    "legit_damage": (1, 1), "legit_shotgun": (2, 2), "legit_bullets": (5, 5),
    "legit_chat": (2, 2), "legit_pickup": (1, 1), "legit_push": (2, 2),
    "legit_teleport": (100, 100), "legit_money": (500, 500), "legit_weapon": (90, 90),
    "legit_armour": (50, 50), "legit_spend": (450, 450), "legit_drive": (1, 1),
    "legit_colour": (1, 1), "legit_kill": (1, 1),
    "cheat_colour": (1, 0), "cheat_speed": (9, 0), "cheat_damage": (1, 0),
    "cheat_bullet_type": (1, 0), "cheat_bullet_origin": (2, 0),
    "cheat_money": (9999999, 450), "cheat_weapon": (38, 0), "cheat_weapon_keeps_legit": (31, 31),
    "cheat_pickup": (1, 0), "cheat_armour": (100, 50), "cheat_jetpack": (2, 0),
    "cheat_invisible": (1, 0), "cheat_vehicle_troll": (1, 0), "cheat_vehicle_warp": (1, 0),
    "cheat_teleport": (1, 0), "cheat_fake_kill": (2, -1), "cheat_health_reapplied": (0, 1),
    "cheat_flood": (100, 6), "flooder_kicked": (0, 1), "same_ip_online": (8, 6),
    "immune_money": (7777, 7777), "ignored_money": (8888, 8888),
    "fuzz_survived": (1, 1), "DONE": (1, 1),
}


def run(server, pawncc, build, plugin, port):
    work = pathlib.Path(tempfile.mkdtemp(prefix="guard-"))
    root = work / "Server"
    shutil.copytree(server, root)
    shutil.copy(build / "GuardHarness.so", root / "components")
    if plugin:
        shutil.copy(build / "DrizzieGuard.so", root / "components")
        env = dict(os.environ, LD_LIBRARY_PATH=str(pawncc.parent.parent / "lib"))
        out = subprocess.run([str(pawncc), str(HERE / "guard_test.pwn"), f"-i{root / 'qawno/include'}",
                              f"-i{HERE.parent / 'include'}", "-;+", "-(+", "-d3",
                              f"-o{root / 'gamemodes/guard_test.amx'}"], capture_output=True, text=True, env=env)
        print(out.stdout + out.stderr)
        if not (root / "gamemodes/guard_test.amx").exists() or "warning" in out.stdout + out.stderr:
            sys.exit("falha (ou aviso) ao compilar guard_test.pwn")
    config = json.loads((root / "config.json").read_text())
    config["announce"] = False
    config["network"]["port"] = port
    config["artwork"]["enable"] = False
    config["pawn"]["main_scripts"] = ["guard_test 1"] if plugin else ["simpletdm 1"]
    config["guard"] = {**{name: 2 for name in LEVEL2}, "flood": 3, "kick_after": 3}
    (root / "config.json").write_text(json.dumps(config))
    try:
        done = subprocess.run(["./omp-server"], cwd=root, capture_output=True, text=True, errors="replace", timeout=90)
        return done.returncode, done.stdout + done.stderr
    except subprocess.TimeoutExpired as error:
        return "tempo esgotado", (error.stdout or b"").decode(errors="replace")
    finally:
        shutil.rmtree(work)


def main():
    server, pawncc, build = (pathlib.Path(arg).resolve() for arg in sys.argv[1:4])
    with ThreadPoolExecutor() as pool:
        without = pool.submit(run, server, pawncc, build, False, 7801)
        with_plugin = pool.submit(run, server, pawncc, build, True, 7802)
        outputs = [without.result(), with_plugin.result()]
    results = []
    for code, text in outputs:
        found = {}
        for line in text.splitlines():
            if "RESULT " in line:
                name, value = line.split("RESULT ", 1)[1].split()
                found[name] = int(value)
        results.append(found)

    failed = 0
    print(f"{'caso':28}{'sem plugin':>12}{'com plugin':>12}")
    for name, expected in EXPECTED.items():
        got = tuple(found.get(name) for found in results)
        ok = got == expected
        failed += not ok
        print(f"{name:28}{str(got[0]):>12}{str(got[1]):>12}  {'ok' if ok else f'FALHOU, esperado {expected}'}")

    code, text = outputs[1]
    before_cheats = text.split("RESULT PHASE_CHEATS")[0]
    checks = {
        "nenhuma deteccao em jogo honesto": "DETECT" not in before_cheats,
        "natives": "NATIVE_FAILURES 0" in text and "FALHOU" not in text,
        "pausa detectada": "PAUSE Caso_Ignorado 1 0" in text and "PAUSE Caso_Ignorado 0 1" in text,
        "imune nao gera deteccao": "DETECT Admin_Imune" not in text,
        "callback pode ignorar": "DETECT Caso_Ignorado money" in text and "[guard] Caso_Ignorado" not in text,
        "encerra sem erro": code == 0 and outputs[0][0] == 0,
    }
    for name, ok in checks.items():
        failed += not ok
        print(f"{'ok' if ok else 'FALHOU'}: {name}")
    if failed or "-v" in sys.argv:
        print(text)
        print("codigos de saida:", outputs[0][0], code)
    sys.exit(bool(failed))


main()
