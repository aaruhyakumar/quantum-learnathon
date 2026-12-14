import type { GateKnowledge } from './learningTypes';

export const GATE_KNOWLEDGE_CATALOG: Record<string, GateKnowledge> = {
  h: {
    gate: 'h',
    name: 'Hadamard Gate',
    category: 'superposition',
    beginnerDescription:
      'Creates a 50/50 superposition by mapping definite states |0⟩ and |1⟩ into equal-amplitude combinations.',
    technicalDescription:
      'Performs a π rotation around the (X+Z)/√2 axis, converting computational basis states into X-basis eigenstates |+⟩ and |−⟩.',
    matrix: ['1/√2 [ 1   1 ]', '     [ 1  -1 ]'],
    equations: {
      stateTransition: '|0⟩ → (|0⟩ + |1⟩)/√2  =  |+⟩\n|1⟩ → (|0⟩ - |1⟩)/√2  =  |−⟩',
      transformation: 'H|ψ⟩ = (X + Z)/√2 |ψ⟩',
    },
    blochEffect: 'Rotates the state vector from the Z-axis (+1 or -1) to the positive or negative X-axis.',
    commonUses: ['Superposition initialization', 'Interference generation', 'Quantum Fourier Transform', 'Qubit basis change'],
  },
  x: {
    gate: 'x',
    name: 'Pauli-X Gate',
    category: 'pauli',
    beginnerDescription:
      'The quantum equivalent of a classical NOT gate. It flips |0⟩ to |1⟩ and |1⟩ to |0⟩.',
    technicalDescription:
      'Performs a π rotation around the X-axis of the Bloch sphere, inverting computational basis amplitudes.',
    matrix: ['[ 0  1 ]', '[ 1  0 ]'],
    equations: {
      stateTransition: '|0⟩ → |1⟩\n|1⟩ → |0⟩',
      transformation: 'X (α|0⟩ + β|1⟩) = β|0⟩ + α|1⟩',
    },
    blochEffect: 'Rotates 180° around the X-axis, mirroring states across the Y-Z plane.',
    commonUses: ['Bit flipping', 'State initialization into |1⟩', 'Parity checks'],
  },
  y: {
    gate: 'y',
    name: 'Pauli-Y Gate',
    category: 'pauli',
    beginnerDescription:
      'Combines a bit flip (like X) and a phase flip (like Z) along with an imaginary phase factor i.',
    technicalDescription:
      'Performs a π rotation around the Y-axis of the Bloch sphere, introducing a relative phase shift of i.',
    matrix: ['[  0  -i ]', '[  i   0 ]'],
    equations: {
      stateTransition: '|0⟩ → i|1⟩\n|1⟩ → -i|0⟩',
      transformation: 'Y = i X Z',
    },
    blochEffect: 'Rotates 180° around the Y-axis of the Bloch sphere.',
    commonUses: ['Basis transformation', 'Hamiltonian simulation', 'Quantum error correction'],
  },
  z: {
    gate: 'z',
    name: 'Pauli-Z Gate',
    category: 'pauli',
    beginnerDescription:
      'Flips the quantum phase of the |1⟩ state by 180° without changing measurement probabilities.',
    technicalDescription:
      'Applies a phase shift of e^(iπ) = -1 to the |1⟩ basis state, leaving |0⟩ unchanged.',
    matrix: ['[ 1   0 ]', '[ 0  -1 ]'],
    equations: {
      stateTransition: '|0⟩ → |0⟩\n|1⟩ → -|1⟩',
      transformation: 'Z (α|0⟩ + β|1⟩) = α|0⟩ - β|1⟩',
    },
    blochEffect: 'Rotates 180° around the Z-axis, swapping |+⟩ and |−⟩ states along the X-axis.',
    commonUses: ['Phase kickback', 'Sign flipping', 'Interference alignment in Grover search'],
  },
  s: {
    gate: 's',
    name: 'Phase Gate (S)',
    category: 'phase',
    beginnerDescription:
      'Applies a quarter-turn (90°) phase shift to the |1⟩ state. Often called the √Z gate.',
    technicalDescription:
      'Applies a relative phase shift of e^(iπ/2) = i to the |1⟩ state; S² = Z.',
    matrix: ['[ 1  0 ]', '[ 0  i ]'],
    equations: {
      stateTransition: '|0⟩ → |0⟩\n|1⟩ → i|1⟩',
      transformation: 'S|ψ⟩ = Rz(π/2)|ψ⟩ (up to global phase)',
    },
    blochEffect: 'Rotates 90° clockwise around the Z-axis of the Bloch sphere.',
    commonUses: ['Clifford group operations', 'Creating Y-basis states from X-basis states'],
  },
  t: {
    gate: 't',
    name: 'T Gate (π/8 Gate)',
    category: 'phase',
    beginnerDescription:
      'Applies an eighth-turn (45°) phase shift to the |1⟩ state. Essential for universal quantum computation.',
    technicalDescription:
      'Applies a phase shift of e^(iπ/4) to |1⟩; T² = S, T⁴ = Z. Enables non-Clifford fault-tolerant universality.',
    matrix: ['[ 1      0     ]', '[ 0  e^(iπ/4) ]'],
    equations: {
      stateTransition: '|0⟩ → |0⟩\n|1⟩ → e^(iπ/4)|1⟩',
      transformation: 'T|ψ⟩ = Rz(π/4)|ψ⟩ (up to global phase)',
    },
    blochEffect: 'Rotates 45° around the Z-axis of the Bloch sphere.',
    commonUses: ['Universal quantum gate sets', 'Magic state distillation', 'Fine phase rotation'],
  },
  rx: {
    gate: 'rx',
    name: 'Rotation-X (Rx)',
    category: 'rotation',
    beginnerDescription:
      'Rotates the quantum state smoothly around the X-axis by a specified angle θ (in radians).',
    technicalDescription:
      'Exponential Hamiltonian evolution under Pauli-X: Rx(θ) = exp(-i θ X / 2) = cos(θ/2) I - i sin(θ/2) X.',
    matrix: ['[ cos(θ/2)   -i sin(θ/2) ]', '[ -i sin(θ/2)   cos(θ/2) ]'],
    equations: {
      stateTransition: '|0⟩ → cos(θ/2)|0⟩ - i sin(θ/2)|1⟩\n|1⟩ → -i sin(θ/2)|0⟩ + cos(θ/2)|1⟩',
      transformation: 'Rx(θ) = exp(-i θ X / 2)',
    },
    blochEffect: 'Continuous rotation of angle θ around the X-axis vector.',
    commonUses: ['Variational Quantum Eigensolvers (VQE)', 'Continuous state preparation', 'QAOA ansatz'],
  },
  ry: {
    gate: 'ry',
    name: 'Rotation-Y (Ry)',
    category: 'rotation',
    beginnerDescription:
      'Rotates the quantum state around the Y-axis by angle θ, adjusting real-valued superposition amplitudes.',
    technicalDescription:
      'Evolution under Pauli-Y: Ry(θ) = exp(-i θ Y / 2) = cos(θ/2) I - i sin(θ/2) Y, preserving purely real amplitudes.',
    matrix: ['[ cos(θ/2)  -sin(θ/2) ]', '[ sin(θ/2)   cos(θ/2) ]'],
    equations: {
      stateTransition: '|0⟩ → cos(θ/2)|0⟩ + sin(θ/2)|1⟩\n|1⟩ → -sin(θ/2)|0⟩ + cos(θ/2)|1⟩',
      transformation: 'Ry(θ) = exp(-i θ Y / 2)',
    },
    blochEffect: 'Continuous rotation of angle θ around the Y-axis vector.',
    commonUses: ['Arbitrary real-amplitude superposition', 'Quantum Machine Learning', 'VQE parameterized circuits'],
  },
  rz: {
    gate: 'rz',
    name: 'Rotation-Z (Rz)',
    category: 'rotation',
    beginnerDescription:
      'Rotates the quantum state around the Z-axis by angle θ, adjusting the relative quantum phase.',
    technicalDescription:
      'Evolution under Pauli-Z: Rz(θ) = exp(-i θ Z / 2) = diag(e^(-iθ/2), e^(iθ/2)).',
    matrix: ['[ e^(-iθ/2)     0     ]', '[    0      e^(iθ/2) ]'],
    equations: {
      stateTransition: '|0⟩ → e^(-iθ/2)|0⟩\n|1⟩ → e^(iθ/2)|1⟩',
      transformation: 'Rz(θ) = exp(-i θ Z / 2)',
    },
    blochEffect: 'Continuous rotation of angle θ around the Z-axis (latitude line).',
    commonUses: ['Phase estimation', 'Diagonal unitary synthesis', 'Quantum chemistry Hamiltonian mapping'],
  },
  cx: {
    gate: 'cx',
    name: 'Controlled-NOT (CX / CNOT)',
    category: 'two-qubit',
    beginnerDescription:
      'Flips the target qubit if and only if the control qubit is in state |1⟩. The primary tool for creating quantum entanglement.',
    technicalDescription:
      'Two-qubit entangling unitary: |0⟩⟨0| ⊗ I + |1⟩⟨1| ⊗ X. Maps product states into maximally entangled Bell states when control is in superposition.',
    matrix: ['[ 1 0 0 0 ]', '[ 0 1 0 0 ]', '[ 0 0 0 1 ]', '[ 0 0 1 0 ]'],
    equations: {
      stateTransition: '|00⟩ → |00⟩\n|01⟩ → |01⟩\n|10⟩ → |11⟩\n|11⟩ → |10⟩',
      transformation: 'CX |c, t⟩ = |c, c ⊕ t⟩',
    },
    blochEffect: 'Non-local operation that entangles two qubits, making individual single-qubit Bloch vectors indeterminate.',
    commonUses: ['Bell & GHZ state preparation', 'Quantum error correction syndrome extraction', 'Quantum teleportation'],
  },
  cz: {
    gate: 'cz',
    name: 'Controlled-Phase / Controlled-Z (CZ)',
    category: 'two-qubit',
    beginnerDescription:
      'Applies a phase flip (-1) if and only if both qubits are in state |1⟩. Symmetric between control and target.',
    technicalDescription:
      'Two-qubit unitary: diag(1, 1, 1, -1). Symmetric entangler equivalent to (I ⊗ H) CX (I ⊗ H).',
    matrix: ['[ 1 0 0  0 ]', '[ 0 1 0  0 ]', '[ 0 0 1  0 ]', '[ 0 0 0 -1 ]'],
    equations: {
      stateTransition: '|00⟩ → |00⟩\n|01⟩ → |01⟩\n|10⟩ → |10⟩\n|11⟩ → -|11⟩',
      transformation: 'CZ |c, t⟩ = (-1)^(c·t) |c, t⟩',
    },
    blochEffect: 'Entangles two qubits through conditional phase shifts.',
    commonUses: ['Cluster state generation in measurement-based quantum computing', 'Surface codes'],
  },
  swap: {
    gate: 'swap',
    name: 'SWAP Gate',
    category: 'two-qubit',
    beginnerDescription:
      'Exchanges the quantum states of two qubits: state of q0 moves to q1 and vice versa.',
    technicalDescription:
      'Two-qubit permutation unitary: |00⟩⟨00| + |01⟩⟨10| + |10⟩⟨01| + |11⟩⟨11|. Synthesizable via 3 alternating CNOT gates.',
    matrix: ['[ 1 0 0 0 ]', '[ 0 0 1 0 ]', '[ 0 1 0 0 ]', '[ 0 0 0 1 ]'],
    equations: {
      stateTransition: '|01⟩ ↔ |10⟩\n|00⟩ → |00⟩\n|11⟩ → |11⟩',
      transformation: 'SWAP |a, b⟩ = |b, a⟩',
    },
    blochEffect: 'Swaps the coordinates of the two individual qubit states.',
    commonUses: ['Qubit routing on constrained quantum hardware architectures', 'Quantum sorting algorithms'],
  },
  sx: {
    gate: 'sx',
    name: 'Square-Root of X (√X)',
    category: 'superposition',
    beginnerDescription:
      'Rotates 90° around the X-axis. Applying √X twice equals a full Pauli-X bit flip; hardware-native on IBM QPUs.',
    technicalDescription:
      'Native superconducting basis gate: √X = (1/2) [[1+i, 1-i], [1-i, 1+i]]. Combined with virtual Rz gates to synthesize any single-qubit unitary.',
    matrix: ['1/2 [ 1+i  1-i ]', '    [ 1-i  1+i ]'],
    equations: {
      stateTransition: '|0⟩ → (|0⟩ - i|1⟩)/√2\n√X · √X = X',
      transformation: '√X = e^(iπ/4) Rx(π/2)',
    },
    blochEffect: 'Rotates 90° around the +X axis on the Bloch sphere.',
    commonUses: ['IBM Eagle/Heron native gate synthesis', 'Superposition creation without Hadamard'],
  },
  sdg: {
    gate: 'sdg',
    name: 'S-Dagger Gate (S†)',
    category: 'phase',
    beginnerDescription: 'Inverse of the S gate: applies a -90° (-π/2) phase rotation around the Z-axis.',
    technicalDescription: 'Adjoint phase gate S† = diag(1, -i) = Rz(-π/2) up to global phase.',
    matrix: ['[ 1   0 ]', '[ 0  -i ]'],
    equations: {
      stateTransition: '|0⟩ → |0⟩\n|1⟩ → -i|1⟩',
      transformation: 'S† S = I',
    },
    blochEffect: 'Rotates -90° around the Z-axis.',
    commonUses: ['Uncomputing S phase shifts', 'Clifford circuits', 'Basis measurement in Y'],
  },
  tdg: {
    gate: 'tdg',
    name: 'T-Dagger Gate (T†)',
    category: 'phase',
    beginnerDescription: 'Inverse of the T gate: applies a -45° (-π/4) phase shift to |1⟩.',
    technicalDescription: 'Adjoint π/8 gate T† = diag(1, e^(-iπ/4)).',
    matrix: ['[ 1      0      ]', '[ 0  e^(-iπ/4) ]'],
    equations: {
      stateTransition: '|0⟩ → |0⟩\n|1⟩ → e^(-iπ/4)|1⟩',
      transformation: 'T† T = I',
    },
    blochEffect: 'Rotates -45° around the Z-axis.',
    commonUses: ['Toffoli decomposition', 'Fault-tolerant Clifford+T synthesis'],
  },
  p: {
    gate: 'p',
    name: 'Phase Gate P(λ)',
    category: 'phase',
    beginnerDescription: 'Applies a continuous relative phase e^(iλ) to |1⟩ while leaving |0⟩ untouched.',
    technicalDescription: 'Diagonal phase unitary P(λ) = diag(1, e^(iλ)).',
    matrix: ['[ 1     0    ]', '[ 0  e^(iλ) ]'],
    equations: {
      stateTransition: '|0⟩ → |0⟩\n|1⟩ → e^(iλ)|1⟩',
      transformation: 'P(λ) = e^(iλ/2) Rz(λ)',
    },
    blochEffect: 'Rotates around the Z-axis by angle λ.',
    commonUses: ['Phase modulation', 'Quantum Fourier Transform'],
  },
  id: {
    gate: 'id',
    name: 'Identity Gate (I)',
    category: 'pauli',
    beginnerDescription: 'Leaves the qubit state completely unchanged (zero rotation).',
    technicalDescription: 'Identity operator I = [[1, 0], [0, 1]].',
    matrix: ['[ 1  0 ]', '[ 0  1 ]'],
    equations: {
      stateTransition: '|ψ⟩ → |ψ⟩',
      transformation: 'I|ψ⟩ = |ψ⟩',
    },
    blochEffect: 'No rotation; state vector remains stationary.',
    commonUses: ['Timing alignment', 'Benchmarking'],
  },
  ccx: {
    gate: 'ccx',
    name: 'Toffoli Gate (CCNOT)',
    category: 'two-qubit',
    beginnerDescription: 'Flips the target qubit if and only if both control qubits are |1⟩.',
    technicalDescription: 'Universal 3-qubit reversible gate; decomposes into 6 CNOTs and T/T†/H gates.',
    matrix: ['8×8 identity with |110⟩ ↔ |111⟩'],
    equations: {
      stateTransition: '|c₁, c₂, t⟩ → |c₁, c₂, t ⊕ (c₁·c₂)⟩',
      transformation: 'CCX = controlled-CNOT',
    },
    blochEffect: 'Creates conditional 3-qubit entanglement across registers.',
    commonUses: ['Quantum arithmetic', 'Multi-qubit oracles', 'Native basis decomposition demos'],
  },
  cp: {
    gate: 'cp',
    name: 'Controlled-Phase CP(λ)',
    category: 'two-qubit',
    beginnerDescription: 'Applies phase e^(iλ) to |11⟩ only.',
    technicalDescription: 'CP(λ) = diag(1, 1, 1, e^(iλ)).',
    matrix: ['[ 1 0 0    0   ]', '[ 0 1 0    0   ]', '[ 0 0 1    0   ]', '[ 0 0 0 e^(iλ) ]'],
    equations: {
      stateTransition: '|11⟩ → e^(iλ)|11⟩',
      transformation: 'CP(λ)|c, t⟩ = e^(iλ·c·t)|c, t⟩',
    },
    blochEffect: 'Entangles qubits via conditional phase rotation.',
    commonUses: ['Quantum Fourier Transform', 'Quantum Phase Estimation'],
  },
  crx: {
    gate: 'crx',
    name: 'Controlled-Rx(θ)',
    category: 'two-qubit',
    beginnerDescription: 'Applies Rx(θ) to target qubit when control is |1⟩.',
    technicalDescription: 'Controlled X-axis rotation CRx(θ).',
    matrix: ['|0⟩⟨0|⊗I + |1⟩⟨1|⊗Rx(θ)'],
    equations: {
      stateTransition: '|1, ψ⟩ → |1⟩ ⊗ Rx(θ)|ψ⟩',
      transformation: 'CRx(θ)',
    },
    blochEffect: 'Conditionally rotates target qubit around the X-axis.',
    commonUses: ['Variational circuits', 'Controlled state preparation'],
  },
  cry: {
    gate: 'cry',
    name: 'Controlled-Ry(θ)',
    category: 'two-qubit',
    beginnerDescription: 'Applies Ry(θ) to target qubit when control is |1⟩.',
    technicalDescription: 'Controlled Y-axis rotation CRy(θ).',
    matrix: ['|0⟩⟨0|⊗I + |1⟩⟨1|⊗Ry(θ)'],
    equations: {
      stateTransition: '|1, ψ⟩ → |1⟩ ⊗ Ry(θ)|ψ⟩',
      transformation: 'CRy(θ)',
    },
    blochEffect: 'Conditionally rotates target qubit around the Y-axis.',
    commonUses: ['State preparation', 'Quantum machine learning'],
  },
  crz: {
    gate: 'crz',
    name: 'Controlled-Rz(θ)',
    category: 'two-qubit',
    beginnerDescription: 'Applies Rz(θ) to target qubit when control is |1⟩.',
    technicalDescription: 'Controlled Z-axis rotation CRz(θ).',
    matrix: ['|0⟩⟨0|⊗I + |1⟩⟨1|⊗Rz(θ)'],
    equations: {
      stateTransition: '|1, ψ⟩ → |1⟩ ⊗ Rz(θ)|ψ⟩',
      transformation: 'CRz(θ)',
    },
    blochEffect: 'Conditionally rotates target qubit around the Z-axis.',
    commonUses: ['Hamiltonian simulation', 'Variational ansätze'],
  },
  ch: {
    gate: 'ch',
    name: 'Controlled-Hadamard (CH)',
    category: 'two-qubit',
    beginnerDescription: 'Applies a Hadamard gate to the target qubit only when the control qubit is |1⟩.',
    technicalDescription: 'CH = |0⟩⟨0|⊗I + |1⟩⟨1|⊗H.',
    matrix: ['|0⟩⟨0|⊗I + |1⟩⟨1|⊗H'],
    equations: {
      stateTransition: '|1, 0⟩ → |1, +⟩',
      transformation: 'CH',
    },
    blochEffect: 'Conditionally moves target qubit into superposition.',
    commonUses: ['Controlled superposition', 'Hadamard test'],
  },
};
