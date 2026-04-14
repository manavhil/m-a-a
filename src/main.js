const COLORS = {
    boardLight: 0xffffff,
    boardDark: 0xff69b4,
    whitePiece: 0xffffff,
    blackPiece: 0xff1493,
    highlight: 0xffff00,
    capture: 0xff0000,
    background: 0xffc0cb
};

let scene, camera, renderer, controls, raycaster, mouse;
let board = [];
let pieces = [];
let selectedPiece = null;
let validMoves = [];
let currentTurn = 'white';
let isAnimating = false;

const GRID_SIZE = 8;
const SQUARE_SIZE = 1;

function init() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(COLORS.background);
    scene.fog = new THREE.Fog(COLORS.background, 5, 25);

    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(4, 8, 8);

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    document.body.appendChild(renderer.domElement);

    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.target.set(3.5, 0, 3.5);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI / 2.1;

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const sunLight = new THREE.DirectionalLight(0xffffff, 0.8);
    sunLight.position.set(5, 10, 5);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    scene.add(sunLight);

    raycaster = new THREE.Raycaster();
    mouse = new THREE.Vector2();

    createBoard();
    setupPieces();

    window.addEventListener('resize', onWindowResize);
    window.addEventListener('click', onClick);
    document.getElementById('reset-btn').addEventListener('click', resetGame);

    animate();
}

function createBoard() {
    const boardGroup = new THREE.Group();
    for (let x = 0; x < GRID_SIZE; x++) {
        board[x] = [];
        for (let z = 0; z < GRID_SIZE; z++) {
            const isLight = (x + z) % 2 === 0;
            const geometry = new THREE.BoxGeometry(SQUARE_SIZE, 0.2, SQUARE_SIZE);
            const material = new THREE.MeshStandardMaterial({
                color: isLight ? COLORS.boardLight : COLORS.boardDark,
                roughness: 0.3,
                metalness: 0.2
            });
            const square = new THREE.Mesh(geometry, material);
            square.position.set(x, -0.1, z);
            square.receiveShadow = true;
            square.userData = { type: 'square', x, z };
            boardGroup.add(square);
            board[x][z] = null;
        }
    }
    scene.add(boardGroup);

    // Decorative border
    const borderGeo = new THREE.BoxGeometry(8.5, 0.15, 8.5);
    const borderMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
    const border = new THREE.Mesh(borderGeo, borderMat);
    border.position.set(3.5, -0.15, 3.5);
    scene.add(border);
}

function createPieceMesh(type, color) {
    const group = new THREE.Group();
    const material = new THREE.MeshStandardMaterial({
        color: color,
        roughness: 0.1,
        metalness: 0.5
    });

    let geometry;
    switch (type) {
        case 'pawn':
            geometry = new THREE.SphereGeometry(0.3, 16, 16);
            const base = new THREE.CylinderGeometry(0.3, 0.4, 0.5, 16);
            const baseMesh = new THREE.Mesh(base, material);
            baseMesh.position.y = 0.25;
            group.add(baseMesh);
            const head = new THREE.Mesh(geometry, material);
            head.position.y = 0.6;
            group.add(head);
            break;
        case 'rook':
            geometry = new THREE.BoxGeometry(0.6, 0.8, 0.6);
            const rookMesh = new THREE.Mesh(geometry, material);
            rookMesh.position.y = 0.4;
            group.add(rookMesh);
            break;
        case 'knight':
            geometry = new THREE.CylinderGeometry(0.2, 0.4, 0.8, 16);
            const kBase = new THREE.Mesh(geometry, material);
            kBase.position.y = 0.4;
            group.add(kBase);
            const kHead = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.4, 0.5), material);
            kHead.position.set(0, 0.7, 0.1);
            group.add(kHead);
            break;
        case 'bishop':
            geometry = new THREE.ConeGeometry(0.3, 0.9, 16);
            const bMesh = new THREE.Mesh(geometry, material);
            bMesh.position.y = 0.45;
            group.add(bMesh);
            const bTop = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), material);
            bTop.position.y = 0.9;
            group.add(bTop);
            break;
        case 'queen':
            const qBase = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 1, 16), material);
            qBase.position.y = 0.5;
            group.add(qBase);
            const qCrown = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.1, 8, 16), material);
            qCrown.rotation.x = Math.PI / 2;
            qCrown.position.y = 1.0;
            group.add(qCrown);
            break;
        case 'king':
            const kiBase = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 1.1, 16), material);
            kiBase.position.y = 0.55;
            group.add(kiBase);
            const kiCross1 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.4, 0.1), material);
            kiCross1.position.y = 1.2;
            group.add(kiCross1);
            const kiCross2 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.1), material);
            kiCross2.position.y = 1.25;
            group.add(kiCross2);
            break;
    }

    group.children.forEach(c => {
        c.castShadow = true;
        c.receiveShadow = true;
    });
    return group;
}

function setupPieces() {
    const layout = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];
    
    // Clear existing pieces
    pieces.forEach(p => scene.remove(p.mesh));
    pieces = [];

    for (let i = 0; i < 8; i++) {
        addPiece('pawn', 'white', i, 1);
        addPiece(layout[i], 'white', i, 0);
        addPiece('pawn', 'black', i, 6);
        addPiece(layout[i], 'black', i, 7);
    }
}

function addPiece(type, color, x, z) {
    const colorHex = color === 'white' ? COLORS.whitePiece : COLORS.blackPiece;
    const mesh = createPieceMesh(type, colorHex);
    mesh.position.set(x, 0, z);
    scene.add(mesh);

    const piece = {
        type,
        color,
        x,
        z,
        mesh
    };
    pieces.push(piece);
    board[x][z] = piece;
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function onClick(event) {
    if (isAnimating) return;

    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObjects(scene.children, true);

    if (intersects.length > 0) {
        let target = intersects[0].object;
        while (target.parent && !target.userData.type && !target.userData.piece) {
            if (target.userData.piece) break;
            // Find the piece object in our array by matching mesh group
            const foundPiece = pieces.find(p => p.mesh === target || p.mesh === target.parent);
            if (foundPiece) {
                handlePieceClick(foundPiece);
                return;
            }
            target = target.parent;
        }

        if (target.userData.type === 'square') {
            handleSquareClick(target.userData.x, target.userData.z);
        }
    }
}

function handlePieceClick(piece) {
    if (piece.color === currentTurn) {
        selectPiece(piece);
    } else if (selectedPiece) {
        // Check if capture
        handleSquareClick(piece.x, piece.z);
    }
}

function selectPiece(piece) {
    // Deselect
    if (selectedPiece) {
        selectedPiece.mesh.position.y = 0;
    }

    selectedPiece = piece;
    selectedPiece.mesh.position.y = 0.2;
    
    // Calculate valid moves (Simplified)
    validMoves = calculateMoves(piece);
    updateStatus(`Selected ${piece.type}. Choose target.`);
}

function handleSquareClick(x, z) {
    if (!selectedPiece) return;

    const move = validMoves.find(m => m.x === x && m.z === z);
    if (move) {
        executeMove(selectedPiece, x, z);
    } else {
        selectedPiece.mesh.position.y = 0;
        selectedPiece = null;
        validMoves = [];
        updateStatus("Invalid move.");
    }
}

function calculateMoves(piece) {
    const moves = [];
    const directions = {
        'rook': [[1,0], [-1,0], [0,1], [0,-1]],
        'bishop': [[1,1], [1,-1], [-1,1], [-1,-1]],
        'queen': [[1,0], [-1,0], [0,1], [0,-1], [1,1], [1,-1], [-1,1], [-1,-1]],
        'king': [[1,0], [-1,0], [0,1], [0,-1], [1,1], [1,-1], [-1,1], [-1,-1]],
        'knight': [[2,1], [2,-1], [-2,1], [-2,-1], [1,2], [1,-2], [-1,2], [-1,-2]]
    };

    if (piece.type === 'pawn') {
        const dir = piece.color === 'white' ? 1 : -1;
        // Forward
        if (isInside(piece.x, piece.z + dir) && !board[piece.x][piece.z + dir]) {
            moves.push({x: piece.x, z: piece.z + dir});
            // Double step
            if ((piece.color === 'white' && piece.z === 1) || (piece.color === 'black' && piece.z === 6)) {
                if (!board[piece.x][piece.z + 2*dir]) moves.push({x: piece.x, z: piece.z + 2*dir});
            }
        }
        // Captures
        [[-1, dir], [1, dir]].forEach(d => {
            const nx = piece.x + d[0], nz = piece.z + d[1];
            if (isInside(nx, nz) && board[nx][nz] && board[nx][nz].color !== piece.color) {
                moves.push({x: nx, z: nz});
            }
        });
    } else if (directions[piece.type]) {
        const isSingleStep = piece.type === 'king' || piece.type === 'knight';
        directions[piece.type].forEach(d => {
            let nx = piece.x + d[0], nz = piece.z + d[1];
            while (isInside(nx, nz)) {
                const hit = board[nx][nz];
                if (!hit) {
                    moves.push({x: nx, z: nz});
                } else {
                    if (hit.color !== piece.color) moves.push({x: nx, z: nz});
                    break;
                }
                if (isSingleStep) break;
                nx += d[0]; nz += d[1];
            }
        });
    }
    return moves;
}

function isInside(x, z) {
    return x >= 0 && x < 8 && z >= 0 && z < 8;
}

function executeMove(piece, tx, tz) {
    isAnimating = true;
    const targetPiece = board[tx][tz];

    // Logic update
    board[piece.x][piece.z] = null;
    
    // Capture animation
    if (targetPiece) {
        createExplosion(targetPiece.mesh.position);
        scene.remove(targetPiece.mesh);
        pieces = pieces.filter(p => p !== targetPiece);
    }

    // Animation
    gsap.to(piece.mesh.position, {
        x: tx,
        z: tz,
        y: 0,
        duration: 0.5,
        ease: "power2.inOut",
        onComplete: () => {
            piece.x = tx;
            piece.z = tz;
            board[tx][tz] = piece;
            
            // Finish turn
            currentTurn = currentTurn === 'white' ? 'black' : 'white';
            document.getElementById('turn-indicator').innerText = `${currentTurn.charAt(0).toUpperCase() + currentTurn.slice(1)}'s Turn`;
            document.getElementById('turn-indicator').style.background = currentTurn === 'white' ? 'rgba(255, 105, 180, 0.8)' : 'rgba(214, 51, 132, 0.8)';
            
            selectedPiece = null;
            validMoves = [];
            isAnimating = false;
            updateStatus("Piece moved.");
            
            checkGameStatus();
        }
    });
}

function createExplosion(pos) {
    const particleCount = 20;
    const particles = [];
    const geo = new THREE.SphereGeometry(0.05, 4, 4);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    for (let i = 0; i < particleCount; i++) {
        const p = new THREE.Mesh(geo, mat);
        p.position.copy(pos);
        scene.add(p);
        particles.push(p);

        gsap.to(p.position, {
            x: pos.x + (Math.random() - 0.5) * 2,
            y: pos.y + Math.random() * 2,
            z: pos.z + (Math.random() - 0.5) * 2,
            duration: 0.8,
            ease: "power2.out"
        });
        gsap.to(p.scale, {
            x: 0, y: 0, z: 0,
            duration: 0.8,
            onComplete: () => scene.remove(p)
        });
    }
}

function checkGameStatus() {
    const kings = pieces.filter(p => p.type === 'king');
    if (kings.length < 2) {
        const winner = kings[0].color;
        updateStatus(`GAME OVER! ${winner.toUpperCase()} WINS! ✨`);
        alert(`${winner.toUpperCase()} WINS! ✨`);
        resetGame();
    }
}

function updateStatus(msg) {
    document.getElementById('game-status').innerText = msg;
}

function resetGame() {
    currentTurn = 'white';
    document.getElementById('turn-indicator').innerText = "White's Turn";
    document.getElementById('turn-indicator').style.background = 'rgba(255, 105, 180, 0.8)';
    
    // Reset logic board
    for(let x=0; x<8; x++) for(let z=0; z<8; z++) board[x][z] = null;
    
    setupPieces();
    updateStatus("Game Reset.");
}

function animate() {
    requestAnimationFrame(animate);
    controls.update();
    
    // Float selected piece
    if (selectedPiece && !isAnimating) {
        selectedPiece.mesh.position.y = 0.2 + Math.sin(Date.now() * 0.005) * 0.05;
    }

    renderer.render(scene, camera);
}

try {
    init();
} catch (e) {
    console.error("Chess initialization failed:", e);
}