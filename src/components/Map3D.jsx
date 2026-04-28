import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Loader, Navigation, Zap, CheckCircle, Eye, Map as MapIcon } from 'lucide-react';

const Map3D = ({ discoveredDevices, selectedDevice, userId, currentPosition = { x: 0, z: 0 } }) => {
  const containerRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const rendererRef = useRef(null);
  const [viewMode, setViewMode] = useState('isometric');
  const [navigationActive, setNavigationActive] = useState(false);
  const [destinationReached, setDestinationReached] = useState(false);
  const [fixedTargetPosition, setFixedTargetPosition] = useState(null);
  const navigationPathRef = useRef([]);
  const devicePositionsRef = useRef(new Map());
  const obstaclesRef = useRef([]);
  const heatmapRef = useRef(null);
  const waveVisualsRef = useRef([]);
  const userMarkerRef = useRef(null);
  const selectedMarkerRef = useRef(null);
  const navLineRef = useRef(null);
  const controlsRef = useRef(null);
  // Removed navSpeedRef as it was used for fake animation

  const initializeScene = useCallback(() => {
    const width = containerRef.current?.clientWidth || 800;
    const height = containerRef.current?.clientHeight || 600;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f172a);
    scene.fog = new THREE.Fog(0x0f172a, 100, 150);

    const camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1000);
    camera.position.set(20, 20, 20);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    containerRef.current?.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.screenSpacePanning = false;
    controls.minDistance = 5;
    controls.maxDistance = 100;
    controls.maxPolarAngle = Math.PI / 2;
    controlsRef.current = controls;

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(30, 40, 20);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    directionalLight.shadow.camera.left = -50;
    directionalLight.shadow.camera.right = 50;
    directionalLight.shadow.camera.top = 50;
    directionalLight.shadow.camera.bottom = -50;
    scene.add(directionalLight);

    const groundGeometry = new THREE.PlaneGeometry(100, 100);
    const groundMaterial = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.1,
      roughness: 0.8
    });
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    generateObstacles(scene);
    generateGrid(scene);

    sceneRef.current = scene;
    cameraRef.current = camera;
    rendererRef.current = renderer;

    return { scene, camera, renderer };
  }, []);

  const generateObstacles = useCallback((scene) => {
    const obstacleConfigs = [
      { x: -15, z: 10, w: 8, h: 6, color: 0x4f46e5 },
      { x: 15, z: 15, w: 10, h: 5, color: 0x8b5cf6 },
      { x: 0, z: -20, w: 20, h: 4, color: 0x7c3aed },
      { x: 20, z: -5, w: 6, h: 8, color: 0x6366f1 }
    ];

    obstacleConfigs.forEach(config => {
      const geometry = new THREE.BoxGeometry(config.w, 5, config.h);
      const material = new THREE.MeshStandardMaterial({
        color: config.color,
        metalness: 0.3,
        roughness: 0.7,
        emissive: config.color,
        emissiveIntensity: 0.1
      });

      const wall = new THREE.Mesh(geometry, material);
      wall.position.set(config.x, 2.5, config.z);
      wall.castShadow = true;
      wall.receiveShadow = true;

      scene.add(wall);
      obstaclesRef.current.push({
        x: config.x,
        z: config.z,
        width: config.w,
        height: config.h,
        mesh: wall
      });
    });
  }, []);

  const generateGrid = useCallback((scene) => {
    const gridHelper = new THREE.GridHelper(100, 20, 0x334155, 0x475569);
    gridHelper.position.y = 0.01;
    scene.add(gridHelper);
  }, []);

  const updateDevicePositions = useCallback((devices) => {
    devices.forEach((device, index) => {
      let x, z;
      const distance = parseFloat(device.distance); // Use 1:1 scale for meters

      if (device.angle !== undefined) {
        // Use real GPS bearing if available
        // Bearing 0 is North (-Z), 90 is East (+X)
        const angleRad = (device.angle * Math.PI) / 180;
        x = Math.sin(angleRad) * distance;
        z = -Math.cos(angleRad) * distance;
      } else {
        // Fallback to artificial distribution
        const angle = (index * (360 / devices.length)) * (Math.PI / 180);
        x = Math.cos(angle) * distance;
        z = Math.sin(angle) * distance;
      }

      devicePositionsRef.current.set(device.sessionId || device.userId, {
        x,
        z,
        device,
        distance: parseFloat(device.distance),
        rssi: device.rssi || -50
      });
    });
  }, []);

  const updateUserMarker = useCallback((scene) => {
    if (userMarkerRef.current) {
      scene.remove(userMarkerRef.current);
    }

    let x = currentPosition.x;
    let z = currentPosition.z;

    // In navigation mode, calculate user position relative to fixed target
    if (navigationActive && fixedTargetPosition && selectedDevice) {
      const devicePos = devicePositionsRef.current.get(selectedDevice.sessionId || selectedDevice.userId);
      if (devicePos) {
        // User = FixedTarget - RelativeVector
        // RelativeVector = DevicePos (since DevicePos is relative to User at 0,0)
        x = fixedTargetPosition.x - devicePos.x;
        z = fixedTargetPosition.z - devicePos.z;
      }
    }

    const userGeometry = new THREE.ConeGeometry(1.5, 4, 32);
    const userMaterial = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      metalness: 0.5,
      roughness: 0.5,
      emissive: 0x10b981,
      emissiveIntensity: 0.3
    });

    const userMarker = new THREE.Mesh(userGeometry, userMaterial);
    userMarker.position.set(x, 2.5, z);
    userMarker.castShadow = true;
    userMarker.receiveShadow = true;

    const glowGeometry = new THREE.SphereGeometry(2, 16, 16);
    const glowMaterial = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.2
    });
    const glow = new THREE.Mesh(glowGeometry, glowMaterial);
    glow.position.copy(userMarker.position);

    const group = new THREE.Group();
    group.add(userMarker);
    group.add(glow);
    userMarkerRef.current = group;
    scene.add(group);
  }, [currentPosition, navigationActive, fixedTargetPosition, selectedDevice]);

  const updateSelectedDeviceMarker = useCallback((scene) => {
    if (selectedMarkerRef.current) {
      scene.remove(selectedMarkerRef.current);
    }

    if (!selectedDevice) return;

    let x, z;
    
    if (navigationActive && fixedTargetPosition) {
      x = fixedTargetPosition.x;
      z = fixedTargetPosition.z;
    } else {
      const devicePos = devicePositionsRef.current.get(selectedDevice.sessionId || selectedDevice.userId);
      if (!devicePos) return;
      x = devicePos.x;
      z = devicePos.z;
    }

    const markerGeometry = new THREE.ConeGeometry(1.2, 3.5, 32);
    const markerMaterial = new THREE.MeshStandardMaterial({
      color: selectedDevice.userType === 'student' ? 0xec4899 : 0x3b82f6,
      metalness: 0.6,
      roughness: 0.4,
      emissive: selectedDevice.userType === 'student' ? 0xec4899 : 0x3b82f6,
      emissiveIntensity: 0.5
    });

    const marker = new THREE.Mesh(markerGeometry, markerMaterial);
    marker.position.set(x, 2.5, z);
    marker.castShadow = true;
    marker.receiveShadow = true;

    const glowGeometry = new THREE.SphereGeometry(1.5, 16, 16);
    const glowMaterial = new THREE.MeshBasicMaterial({
      color: selectedDevice.userType === 'student' ? 0xec4899 : 0x3b82f6,
      transparent: true,
      opacity: 0.3
    });
    const glow = new THREE.Mesh(glowGeometry, glowMaterial);
    glow.position.copy(marker.position);

    const group = new THREE.Group();
    group.add(marker);
    group.add(glow);
    selectedMarkerRef.current = group;
    scene.add(group);
  }, [selectedDevice]);

  const createBluetoothHeatmap = useCallback((scene) => {
    if (heatmapRef.current) {
      scene.remove(heatmapRef.current);
    }

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = 'rgba(0, 0, 0, 0)';
    ctx.fillRect(0, 0, 256, 256);

    devicePositionsRef.current.forEach(devicePos => {
      const x = ((devicePos.x + 50) / 100) * 256;
      const z = ((devicePos.z + 50) / 100) * 256;

      const strength = (devicePos.rssi + 100) / 50;
      const radius = 30 * strength;

      const gradient = ctx.createRadialGradient(x, z, 0, x, z, radius);
      gradient.addColorStop(0, `rgba(239, 68, 68, ${0.6 * strength})`);
      gradient.addColorStop(0.5, `rgba(249, 115, 22, ${0.3 * strength})`);
      gradient.addColorStop(1, 'rgba(249, 115, 22, 0)');

      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 256, 256);
    });

    const texture = new THREE.CanvasTexture(canvas);
    const geometry = new THREE.PlaneGeometry(100, 100);
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: 0.4
    });

    const heatmap = new THREE.Mesh(geometry, material);
    heatmap.rotation.x = -Math.PI / 2;
    heatmap.position.y = 0.02;
    heatmapRef.current = heatmap;
    scene.add(heatmap);
  }, []);

  const createWaveVisuals = useCallback((scene) => {
    waveVisualsRef.current.forEach(wave => scene.remove(wave));
    waveVisualsRef.current = [];

    devicePositionsRef.current.forEach(devicePos => {
      for (let i = 0; i < 3; i++) {
        const ringGeometry = new THREE.RingGeometry(2 + i * 1.5, 2.5 + i * 1.5, 64);
        const ringMaterial = new THREE.MeshBasicMaterial({
          color: 0xff6b6b,
          transparent: true,
          opacity: 0.4 - i * 0.1,
          side: THREE.DoubleSide
        });

        const ring = new THREE.Mesh(ringGeometry, ringMaterial);
        ring.rotation.x = Math.PI / 2.5;
        ring.position.set(devicePos.x, 1, devicePos.z);

        scene.add(ring);
        waveVisualsRef.current.push({
          mesh: ring,
          baseRadius: 2 + i * 1.5,
          speed: 0.02 + i * 0.01,
          maxRadius: 15,
          startTime: Date.now()
        });
      }
    });
  }, []);

  const handleNavigation = useCallback(() => {
    if (!selectedDevice) return;

    const devicePos = devicePositionsRef.current.get(selectedDevice.sessionId || selectedDevice.userId);
    if (!devicePos) return;

    setFixedTargetPosition({ x: devicePos.x, z: devicePos.z });
    setNavigationActive(true);
    setDestinationReached(false);

    // Draw a static path from start (0,0) to target
    navigationPathRef.current = [
      { x: 0, z: 0 },
      { x: devicePos.x, z: devicePos.z }
    ];
  }, [selectedDevice]);

  const generatePath = (start, end) => {
    // Simplified path generation (straight line)
    return [start, end];
  };

  const drawNavigationPath = useCallback((scene) => {
    if (navLineRef.current) {
      scene.remove(navLineRef.current);
    }

    if (navigationPathRef.current.length === 0) return;

    // If navigation is active, we should draw the path from User to Target
    // User position might have changed, so we should recalculate the start point?
    // Actually, if we want the path to stay fixed in the world, we use the original coordinates.
    // Start was (0,0) relative to original user position.
    // Target was (x,z).
    // So the path line in world space is fixed.
    
    const points = navigationPathRef.current.map(
      p => new THREE.Vector3(p.x, 0.1, p.z)
    );

    const lineGeometry = new THREE.BufferGeometry().setFromPoints(points);
    const lineMaterial = new THREE.LineBasicMaterial({
      color: 0xfbbf24,
      linewidth: 3,
      transparent: true,
      opacity: 0.7
    });

    const line = new THREE.Line(lineGeometry, lineMaterial);
    navLineRef.current = line;
    scene.add(line);
  }, []);

  const updateCamera = useCallback((camera) => {
    if (!userMarkerRef.current || !controlsRef.current) return;

    const userPos = userMarkerRef.current.position;

    switch (viewMode) {
      case 'topdown':
        camera.position.set(userPos.x, 50, userPos.z);
        controlsRef.current.target.set(userPos.x, 0, userPos.z);
        break;

      case 'isometric':
        camera.position.set(
          userPos.x + 25,
          25,
          userPos.z + 25
        );
        controlsRef.current.target.set(userPos.x, 0, userPos.z);
        break;

      case 'firstperson':
        camera.position.set(userPos.x, 1.5, userPos.z);
        if (selectedMarkerRef.current) {
          const targetPos = selectedMarkerRef.current.position;
          controlsRef.current.target.set(targetPos.x, 1.5, targetPos.z);
        } else {
          controlsRef.current.target.set(userPos.x, 1.5, userPos.z + 10);
        }
        break;

      default:
        break;
    }
  }, [viewMode]);

  const animationLoop = useCallback(() => {
    if (!sceneRef.current || !cameraRef.current || !rendererRef.current) return;

    requestAnimationFrame(animationLoop);

    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const renderer = rendererRef.current;

    waveVisualsRef.current.forEach(wave => {
      const elapsed = (Date.now() - wave.startTime) / 1000;
      const scale = 1 + elapsed * wave.speed;

      if (wave.baseRadius * scale > wave.maxRadius) {
        scene.remove(wave.mesh);
        waveVisualsRef.current = waveVisualsRef.current.filter(w => w !== wave);
      } else {
        wave.mesh.scale.set(scale, scale, scale);
        wave.mesh.material.opacity = Math.max(0, 0.4 - scale * 0.1);
      }
    });

    obstaclesRef.current.forEach(obstacle => {
      obstacle.mesh.rotation.y += 0.0005;
    });

    // Removed fake navigation animation logic

    if (controlsRef.current) {
      controlsRef.current.update();
    }
    updateCamera(camera);
    renderer.render(scene, camera);
  }, [updateCamera]); // Removed navigationActive dependency since we don't animate based on it anymore

  useEffect(() => {
    const { scene } = initializeScene();

    updateUserMarker(scene);
    updateSelectedDeviceMarker(scene);

    return () => {
      if (rendererRef.current && containerRef.current) {
        containerRef.current.removeChild(rendererRef.current.domElement);
      }
    };
  }, []);

  useEffect(() => {
    if (discoveredDevices && discoveredDevices.length > 0) {
      updateDevicePositions(discoveredDevices);

      if (sceneRef.current) {
        createBluetoothHeatmap(sceneRef.current);
        createWaveVisuals(sceneRef.current);
        
        // Update markers if in navigation mode to reflect new relative positions
        if (navigationActive) {
          updateUserMarker(sceneRef.current);
          updateSelectedDeviceMarker(sceneRef.current);
          
          // Check if reached destination (e.g. within 1 meter)
          if (selectedDevice && fixedTargetPosition) {
             const devicePos = devicePositionsRef.current.get(selectedDevice.sessionId || selectedDevice.userId);
             if (devicePos && devicePos.distance < 1.0) {
                 setDestinationReached(true);
                 // Optional: End navigation automatically?
                 // setNavigationActive(false); 
             }
          }
        }
      }
    }
  }, [discoveredDevices, updateDevicePositions, createBluetoothHeatmap, createWaveVisuals, navigationActive, updateUserMarker, updateSelectedDeviceMarker, selectedDevice, fixedTargetPosition]);

  useEffect(() => {
    if (sceneRef.current) {
      updateSelectedDeviceMarker(sceneRef.current);
      if (navigationPathRef.current.length > 0) {
        drawNavigationPath(sceneRef.current);
      }
    }
  }, [selectedDevice, updateSelectedDeviceMarker, drawNavigationPath]);


  useEffect(() => {
    animationLoop();
  }, [animationLoop]);

  return (
    <div className="w-full h-full relative bg-slate-900 rounded-lg overflow-hidden">
      <div ref={containerRef} className="w-full h-full" />

      <div className="absolute top-4 left-4 flex gap-2 flex-wrap">
        {['topdown', 'isometric', 'firstperson'].map(mode => (
          <button
            key={mode}
            onClick={() => setViewMode(mode)}
            className={`px-3 py-2 rounded-lg text-xs font-semibold transition ${
              viewMode === mode
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
            }`}
          >
            {mode === 'topdown' && '📍 Top'}
            {mode === 'isometric' && '📐 Iso'}
            {mode === 'firstperson' && '👁 1P'}
          </button>
        ))}
      </div>

      {selectedDevice && !navigationActive && (
        <button
          onClick={handleNavigation}
          className="absolute bottom-4 right-4 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-3 rounded-lg font-semibold flex items-center gap-2 transition shadow-lg"
        >
          <Navigation size={18} />
          Navigate to {selectedDevice.name || 'Person'}
        </button>
      )}

      {navigationActive && (
        <div className="absolute bottom-4 right-4 bg-blue-600 text-white px-4 py-3 rounded-lg flex items-center gap-2 animate-pulse shadow-lg">
          <Loader size={18} className="animate-spin" />
          Navigating...
        </div>
      )}

      {destinationReached && (
        <div className="absolute bottom-4 right-4 bg-green-600 text-white px-4 py-3 rounded-lg flex items-center gap-2 animate-pulse shadow-lg">
          <CheckCircle size={18} />
          ✓ Destination Reached!
        </div>
      )}

      <div className="absolute bottom-4 left-4 text-xs text-slate-400 space-y-1 bg-slate-800 bg-opacity-70 px-3 py-2 rounded-lg">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 bg-green-500 rounded-full" />
          <span>You (Green)</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 bg-pink-500 rounded-full" />
          <span>Students (Pink)</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 bg-blue-500 rounded-full" />
          <span>Teachers (Blue)</span>
        </div>
        <div className="flex items-center gap-2">
          <Zap size={12} className="text-red-500" />
          <span>Bluetooth Waves</span>
        </div>
      </div>
    </div>
  );
};

export default Map3D;
