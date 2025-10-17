import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader";
import { MTLLoader } from "three/examples/jsm/loaders/MTLLoader";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls";
import { Download, RotateCcw } from "lucide-react";
import { supabase } from "../lib/supabase";

export default function ModelViewer({ modelData }) {
  const containerRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const rendererRef = useRef(null);
  const controlsRef = useRef(null);
  const modelRef = useRef(null);

  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!containerRef.current) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1a1a);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      45,
      containerRef.current.clientWidth / containerRef.current.clientHeight,
      0.1,
      1000
    );
    camera.position.set(0, 0, 5);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
    });
    renderer.setSize(
      containerRef.current.clientWidth,
      containerRef.current.clientHeight
    );
    renderer.setPixelRatio(window.devicePixelRatio);
    containerRef.current.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controlsRef.current = controls;

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(5, 5, 5);
    scene.add(directionalLight);

    const directionalLight2 = new THREE.DirectionalLight(0xffffff, 0.5);
    directionalLight2.position.set(-5, 5, -5);
    scene.add(directionalLight2);

    loadModel();

    const animate = () => {
      requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!containerRef.current) return;
      camera.aspect =
        containerRef.current.clientWidth / containerRef.current.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(
        containerRef.current.clientWidth,
        containerRef.current.clientHeight
      );
    };
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      if (containerRef.current && renderer.domElement) {
        containerRef.current.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, []);

  const loadModel = async () => {
    const scene = sceneRef.current;
    if (!scene) return;

    try {
      const mtlLoader = new MTLLoader();

      if (
        modelData.textureUrls &&
        Object.keys(modelData.textureUrls).length > 0
      ) {
        mtlLoader.setResourcePath("");
        mtlLoader.setMaterialOptions({
          normalizeRGB: true,
        });
      }

      const materials = await new Promise((resolve, reject) => {
        mtlLoader.load(modelData.mtlUrl, resolve, undefined, reject);
      });

      materials.preload();

      if (
        modelData.textureUrls &&
        Object.keys(modelData.textureUrls).length > 0
      ) {
        Object.keys(materials.materials).forEach((materialName) => {
          const material = materials.materials[materialName];

          if (material.map && material.map.image) {
            const textureName = material.map.image.currentSrc
              ? material.map.image.currentSrc.split("/").pop()
              : material.map.image.src.split("/").pop();

            if (modelData.textureUrls[textureName]) {
              const textureLoader = new THREE.TextureLoader();
              material.map = textureLoader.load(
                modelData.textureUrls[textureName]
              );
            }
          }

          [
            "aoMap",
            "bumpMap",
            "normalMap",
            "specularMap",
            "emissiveMap",
            "alphaMap",
          ].forEach((mapType) => {
            if (material[mapType]) {
              const textureName = material[mapType].image
                ? material[mapType].image.src.split("/").pop()
                : "";

              if (textureName && modelData.textureUrls[textureName]) {
                const textureLoader = new THREE.TextureLoader();
                material[mapType] = textureLoader.load(
                  modelData.textureUrls[textureName]
                );
              }
            }
          });
        });
      }

      const objLoader = new OBJLoader();
      objLoader.setMaterials(materials);

      const object = await new Promise((resolve, reject) => {
        objLoader.load(modelData.objUrl, resolve, undefined, reject);
      });

      const box = new THREE.Box3().setFromObject(object);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());

      const maxDim = Math.max(size.x, size.y, size.z);
      const scale = 2 / maxDim;
      object.scale.setScalar(scale);

      object.position.sub(center.multiplyScalar(scale));

      scene.add(object);
      modelRef.current = object;

      cameraRef.current.position.set(0, 0, 3);
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    } catch (error) {
      console.error("Error loading model:", error);
      alert("Failed to load 3D model. Please check your files.");
    }
  };

  const handleDownloadScreenshot = async () => {
    if (!rendererRef.current) return;

    setDownloading(true);
    try {
      rendererRef.current.render(sceneRef.current, cameraRef.current);

      const dataUrl = rendererRef.current.domElement.toDataURL("image/png");

      const link = document.createElement("a");
      link.download = "model-screenshot.png";
      link.href = dataUrl;
      link.click();

      await cleanupFiles();
    } catch (error) {
      console.error("Error downloading screenshot:", error);
      alert("Failed to download screenshot");
    } finally {
      setDownloading(false);
    }
  };

  const cleanupFiles = async () => {
    try {
      const { data: session } = await supabase
        .from("model_sessions")
        .select("*")
        .eq("id", modelData.sessionId)
        .single();

      if (!session) return;

      const filesToDelete = [
        session.obj_file_path,
        session.mtl_file_path,
        ...(session.texture_files || []),
      ].filter(Boolean);

      for (const filePath of filesToDelete) {
        await supabase.storage.from("3d-models").remove([filePath]);
      }

      await supabase
        .from("model_sessions")
        .delete()
        .eq("id", modelData.sessionId);

      console.log("Files cleaned up successfully");
    } catch (error) {
      console.error("Error cleaning up files:", error);
    }
  };

  const handleReset = () => {
    if (!cameraRef.current || !controlsRef.current) return;
    cameraRef.current.position.set(0, 0, 3);
    controlsRef.current.target.set(0, 0, 0);
    controlsRef.current.update();
  };

  return (
    <div className="w-full h-screen flex flex-col bg-gray-900">
      <div className="bg-gray-800 p-4 shadow-lg">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <h1 className="text-2xl font-bold text-white">3D Model Viewer</h1>
          <div className="flex gap-3">
            <button
              onClick={handleReset}
              className="px-4 py-2 bg-gray-700 text-white rounded-lg font-medium hover:bg-gray-600 flex items-center gap-2"
            >
              <RotateCcw className="w-5 h-5" />
              Reset View
            </button>
            <button
              onClick={handleDownloadScreenshot}
              disabled={downloading}
              className="px-6 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed flex items-center gap-2"
            >
              <Download className="w-5 h-5" />
              {downloading ? "Downloading..." : "Download Screenshot"}
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 relative">
        <div ref={containerRef} className="w-full h-full" />

        <div className="absolute bottom-6 left-6 bg-gray-800 bg-opacity-90 text-white p-4 rounded-lg text-sm">
          <div className="font-bold mb-2">Controls:</div>
          <div>Left Click + Drag: Rotate</div>
          <div>Right Click + Drag: Pan</div>
          <div>Scroll: Zoom</div>
        </div>
      </div>
    </div>
  );
}
