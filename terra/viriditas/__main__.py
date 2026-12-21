"""python -m terra.viriditas <subcomando> [--help]

validar · intervalos · resumen · concordancia · predicciones · satelite · verdor · grados-dia · sellar · informe ·
seleccion-lectura · plantillas · vocabulario. Without arguments it prints the help. `intervalos` without arguments
still shows the shared fictitious cases, as before.
"""
import sys

from .cli import main

if __name__ == "__main__":
    sys.exit(main())
