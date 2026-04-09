import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
import { useCampus } from '../context/CampusContext';
import { LOCATIONS, FLOORS, CANVAS } from '../config/locations';
import './ThreeScene.css';

const ThreeScene = () => {
  const mountRef = useRef(null);
  const { handleRoomSelect, occupancyData, selectedRoom } = useCampus();
  
  // Store refs to keep track of meshes
  const sceneRef = useRef(null);
  const meshesRef = useRef(new Map());
  const rendererRef = useRef(null);
  
  useEffect(() => {
    if (!mountRef.current) return;
    
    // --- 1. Setup Scene ---
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0f19);
    scene.fog = new THREE.Fog(0x0b0f19, 50, 1500);
    sceneRef.current = scene;

    // --- 2. Camera ---
    const width = mountRef.current.clientWidth;
    const height = mountRef.current.clientHeight;
    const camera = new THREE.PerspectiveCamera(45, width / height, 1, 2000);
    
    // Position camera to look down at the campus
    // Since canvas is 580x760, we center it.
    camera.position.set(CANVAS.width / 2, 800, CANVAS.height + 400);

    // --- 3. Renderer ---
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.shadowMap.enabled = true;
    mountRef.current.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // --- 4. Controls ---
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.target.set(CANVAS.width / 2, 0, CANVAS.height / 2);
    controls.maxPolarAngle = Math.PI / 2 - 0.1; // Don't go below ground

    // --- 5. Lights ---
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
    dirLight.position.set(1000, 1500, 1000);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.left = -500;
    dirLight.shadow.camera.right = 1000;
    dirLight.shadow.camera.top = 1000;
    dirLight.shadow.camera.bottom = -500;
    scene.add(dirLight);
    
    // Add a blue rim light for that tech look
    const rimLight = new THREE.DirectionalLight(0x3b82f6, 0.5);
    rimLight.position.set(-1000, 500, -1000);
    scene.add(rimLight);

    // --- 6. Build Campus from Config ---
    const floorHeight = 40; // Height of each floor in 3D
    const floorSpacing = 10; // Gap between floors
    
    // Ground Plane
    const groundGeo = new THREE.PlaneGeometry(2000, 2000);
    const groundMat = new THREE.MeshStandardMaterial({ 
      color: 0x111827,
      depthWrite: false,
      roughness: 0.8
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -10;
    ground.receiveShadow = true;
    scene.add(ground);
    
    // Grid Helper
    const grid = new THREE.GridHelper(2000, 40, 0x1e293b, 0x0f172a);
    grid.position.y = -9;
    scene.add(grid);

    // Create materials
    const glassMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.2,
      roughness: 0.1,
      transmission: 0.6,
      transparent: true,
      opacity: 0.8,
      thickness: 1.0,
      envMapIntensity: 1.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
      side: THREE.DoubleSide
    });

    const floorSlabMaterial = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.7
    });

    // Generate Floors and Rooms
    FLOORS.forEach(floor => {
      const yPos = floor.id * (floorHeight + floorSpacing);
      
      // We could add a solid slab for each floor here
      
      // Get rooms for this floor
      const floorRooms = LOCATIONS.filter(l => l.floor === floor.id);
      
      floorRooms.forEach(room => {
        // Room Dimensions from 2D Config
        const { x, y, width: w, height: h } = room.position2D;
        
        // Create Room Geometry
        const geo = new THREE.BoxGeometry(w, floorHeight, h);
        
        // Clone material so we can change colors individually
        const mat = glassMaterial.clone();
        
        const mesh = new THREE.Mesh(geo, mat);
        
        // Position translation (2D to 3D): 
        // 2D x = 3D x, 2D y = 3D z
        // Note: Box geometry is centered, so we add w/2 and h/2
        mesh.position.set(x + w/2, yPos + floorHeight/2, y + h/2);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        
        // Store metadata
        mesh.userData = { id: room.id, name: room.name, originalColor: 0x2563eb }; // Default tech blue
        
        // Outline edges
        const edges = new THREE.EdgesGeometry(geo);
        const line = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.5 }));
        mesh.add(line);
        
        scene.add(mesh);
        meshesRef.current.set(room.id, mesh);
      });
    });

    // --- 7. Raycaster setup ---
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    const onMouseClick = (event) => {
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);
      
      // Check intersections with rooms only
      const roomMeshes = Array.from(meshesRef.current.values());
      const intersects = raycaster.intersectObjects(roomMeshes);

      if (intersects.length > 0) {
        const roomId = intersects[0].object.userData.id;
        handleRoomSelect(roomId); // Emit to context
      } else {
        handleRoomSelect(null);
      }
    };

    renderer.domElement.addEventListener('click', onMouseClick);
    
    // Setup window resize
    const handleResize = () => {
      if (!mountRef.current) return;
      const w = mountRef.current.clientWidth;
      const h = mountRef.current.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // Expose API for external updates
    window.campusAPI = {
      selectRoom: (roomId) => {
        // We will handle this in a React effect instead of here, 
        // but keeping interface available if needed outside React
      }
    };

    // --- 8. Animation Loop ---
    let reqId;
    const animate = () => {
      reqId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    // --- Cleanup ---
    return () => {
      cancelAnimationFrame(reqId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('click', onMouseClick);
      if (mountRef.current) {
        mountRef.current.removeChild(renderer.domElement);
      }
    };
  }, []); // Run once on mount

  // --- Effect: Handle occupancy / selection updates ---
  useEffect(() => {
    meshesRef.current.forEach((mesh, id) => {
      // 1. Determine base color via Occupancy
      const count = occupancyData[id] || 0;
      const roomConfig = LOCATIONS.find(l => l.id === id);
      const capacity = roomConfig ? (roomConfig.capacity || 1) : 1;
      const ratio = count / capacity;
      
      let baseColor = new THREE.Color(0x2563eb); // Default blue
      if (ratio > 0.8) baseColor.setHex(0xef4444); // Red
      else if (ratio > 0.4) baseColor.setHex(0xf59e0b); // Yellow
      else if (count > 0) baseColor.setHex(0x10b981); // Green
      else baseColor.setHex(0x1e3a8a); // Empty (dark blue)

      mesh.material.color = baseColor;
      
      // 2. Determine Emissive/Highlight state via Selection
      if (selectedRoom === id) {
        mesh.material.emissive = baseColor;
        mesh.material.emissiveIntensity = 0.6;
        
        // Pop it up slightly
        mesh.position.y = (roomConfig.floor * 50) + 20 + 10; // floorPos + boxHeight/2 + highlightOffset
      } else {
        mesh.material.emissiveIntensity = 0;
        // Reset position
        if (roomConfig) {
           mesh.position.y = (roomConfig.floor * 50) + 20; 
        }
      }
    });
  }, [occupancyData, selectedRoom]);

  return <div ref={mountRef} className="three-scene-wrapper" />;
};

export default ThreeScene;
