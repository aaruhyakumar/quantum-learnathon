from fastapi import APIRouter, HTTPException
from app.schemas.synthesis import (
    DecomposeRequest,
    UnitarySynthesisRequest,
    StateSynthesisRequest,
    SynthesisResponse,
)
from app.services.synthesis_service import synthesis_service

router = APIRouter(prefix="/synthesis", tags=["Synthesis & Decomposition"])


@router.post("/decompose", response_model=SynthesisResponse)
def decompose_circuit_or_gate(request: DecomposeRequest):
    """
    Decompose a circuit, single gate, or unitary matrix into a target native hardware basis set.
    """
    try:
        return synthesis_service.decompose(request)
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Decomposition error: {str(e)}")


@router.post("/from-unitary", response_model=SynthesisResponse)
def synthesize_from_unitary(request: UnitarySynthesisRequest):
    """
    Synthesize a 1- or 2-qubit unitary matrix (2x2 or 4x4) into a quantum circuit and native basis gates.
    """
    try:
        return synthesis_service.synthesize_from_unitary(request)
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Unitary synthesis error: {str(e)}")


@router.post("/from-state", response_model=SynthesisResponse)
def synthesize_from_state(request: StateSynthesisRequest):
    """
    Synthesize a 1- or 2-qubit state-preparation circuit from target complex amplitudes or Bloch (theta, phi).
    """
    try:
        return synthesis_service.synthesize_from_state(request)
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"State synthesis error: {str(e)}")
