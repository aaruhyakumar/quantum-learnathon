from typing import Any, Dict, List
from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.services.nvidia_optimize_service import nvidia_optimize_service

router = APIRouter(prefix="/ai", tags=["AI Architect"])


class AiOptimizeInsightsRequest(BaseModel):
    original_circuit: Dict[str, Any] = Field(default_factory=dict)
    optimized_circuit: Dict[str, Any] = Field(default_factory=dict)
    passes: List[str] = Field(default_factory=list)
    improvements: Dict[str, Any] = Field(default_factory=dict)


@router.post("/optimize")
def ai_optimize_insights(request: AiOptimizeInsightsRequest):
    """Analyze circuit optimization improvements using NVIDIA NIM."""
    return nvidia_optimize_service.analyze_optimization(
        original_circuit=request.original_circuit,
        optimized_circuit=request.optimized_circuit,
        passes=request.passes,
        improvements=request.improvements,
    )
