import { useState } from "react";
import { Upload, CheckCircle, Loader2 } from "lucide-react";
import { supabase } from "../lib/supabase";
import { parseMTLForTextures } from "../utils/mtlParser";

export default function ModelUploader({ onModelLoaded }) {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [sessionId, setSessionId] = useState(null);

  const [objFile, setObjFile] = useState(null);
  const [mtlFile, setMtlFile] = useState(null);
  const [requiredTextures, setRequiredTextures] = useState([]);
  const [uploadedTextures, setUploadedTextures] = useState({});

  const handleObjUpload = async (e) => {
    const file = e.target.files[0];
    if (!file || !file.name.endsWith(".obj")) {
      alert("Please upload a valid .obj file");
      return;
    }
    setObjFile(file);
  };

  const handleObjSubmit = async () => {
    if (!objFile) return;

    setLoading(true);
    try {
      const { data: session, error: sessionError } = await supabase
        .from("model_sessions")
        .insert({})
        .select()
        .single();

      if (sessionError) throw sessionError;

      const objPath = `${session.id}/${objFile.name}`;
      const { error: uploadError } = await supabase.storage
        .from("3d-models")
        .upload(objPath, objFile);

      if (uploadError) throw uploadError;

      await supabase
        .from("model_sessions")
        .update({ obj_file_path: objPath })
        .eq("id", session.id);

      setSessionId(session.id);
      setStep(2);
    } catch (error) {
      console.error("Error uploading OBJ:", error);
      alert("Failed to upload OBJ file");
    } finally {
      setLoading(false);
    }
  };

  const handleMtlUpload = async (e) => {
    const file = e.target.files[0];
    if (!file || !file.name.endsWith(".mtl")) {
      alert("Please upload a valid .mtl file");
      return;
    }
    setMtlFile(file);
  };

  const handleMtlSubmit = async () => {
    if (!mtlFile || !sessionId) return;

    setLoading(true);
    try {
      const mtlContent = await mtlFile.text();
      const textures = parseMTLForTextures(mtlContent);

      const mtlPath = `${sessionId}/${mtlFile.name}`;
      const { error: uploadError } = await supabase.storage
        .from("3d-models")
        .upload(mtlPath, mtlFile);

      if (uploadError) throw uploadError;

      await supabase
        .from("model_sessions")
        .update({ mtl_file_path: mtlPath })
        .eq("id", sessionId);

      setRequiredTextures(textures);

      if (textures.length === 0) {
        await loadModel();
      } else {
        setStep(3);
      }
    } catch (error) {
      console.error("Error uploading MTL:", error);
      alert("Failed to upload MTL file");
    } finally {
      setLoading(false);
    }
  };

  const handleTextureUpload = (textureName, file) => {
    setUploadedTextures((prev) => ({
      ...prev,
      [textureName]: file,
    }));
  };

  const handleTexturesSubmit = async () => {
    if (Object.keys(uploadedTextures).length !== requiredTextures.length) {
      alert("Please upload all required textures");
      return;
    }

    setLoading(true);
    try {
      const texturePaths = [];

      for (const [name, file] of Object.entries(uploadedTextures)) {
        const path = `${sessionId}/${name}`;
        const { error } = await supabase.storage
          .from("3d-models")
          .upload(path, file);

        if (error) throw error;
        texturePaths.push(path);
      }

      await supabase
        .from("model_sessions")
        .update({ texture_files: texturePaths })
        .eq("id", sessionId);

      await loadModel();
    } catch (error) {
      console.error("Error uploading textures:", error);
      alert("Failed to upload textures");
    } finally {
      setLoading(false);
    }
  };

  const loadModel = async () => {
    try {
      const { data: session } = await supabase
        .from("model_sessions")
        .select("*")
        .eq("id", sessionId)
        .single();

      if (!session) throw new Error("Session not found");

      const { data: objData } = supabase.storage
        .from("3d-models")
        .getPublicUrl(session.obj_file_path);

      const { data: mtlData } = supabase.storage
        .from("3d-models")
        .getPublicUrl(session.mtl_file_path);

      const textureUrls = {};
      if (session.texture_files && session.texture_files.length > 0) {
        for (const texturePath of session.texture_files) {
          const fileName = texturePath.split("/").pop();
          const { data } = supabase.storage
            .from("3d-models")
            .getPublicUrl(texturePath);
          textureUrls[fileName] = data.publicUrl;
        }
      }

      onModelLoaded({
        sessionId: session.id,
        objUrl: objData.publicUrl,
        mtlUrl: mtlData.publicUrl,
        textureUrls,
      });
    } catch (error) {
      console.error("Error loading model:", error);
      alert("Failed to load model");
    }
  };

  const allTexturesUploaded = requiredTextures.every(
    (name) => uploadedTextures[name]
  );

  return (
    <div className="w-full max-w-2xl mx-auto p-8">
      <div className="bg-gray-800 rounded-lg shadow-xl p-8">
        <h1 className="text-3xl font-bold text-white mb-8 text-center">
          3D Model Viewer
        </h1>

        <div className="mb-8 flex items-center justify-center gap-4">
          <StepIndicator
            number={1}
            active={step === 1}
            completed={step > 1}
            label="OBJ File"
          />
          <div className="h-1 w-16 bg-gray-600"></div>
          <StepIndicator
            number={2}
            active={step === 2}
            completed={step > 2}
            label="MTL File"
          />
          <div className="h-1 w-16 bg-gray-600"></div>
          <StepIndicator
            number={3}
            active={step === 3}
            completed={step > 3}
            label="Textures"
          />
        </div>

        {step === 1 && (
          <div className="space-y-6">
            <div>
              <label className="block text-white text-lg font-medium mb-3">
                Upload OBJ File
              </label>
              <input
                type="file"
                accept=".obj"
                onChange={handleObjUpload}
                className="hidden"
                id="obj-upload"
              />
              <label
                htmlFor="obj-upload"
                className="flex items-center justify-center w-full p-8 border-2 border-dashed border-gray-600 rounded-lg cursor-pointer hover:border-blue-500 transition-colors"
              >
                <div className="text-center">
                  <Upload className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                  <p className="text-white">
                    {objFile ? objFile.name : "Click to select OBJ file"}
                  </p>
                </div>
              </label>
            </div>

            <button
              onClick={handleObjSubmit}
              disabled={!objFile || loading}
              className="w-full py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Uploading...
                </>
              ) : (
                "Continue"
              )}
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-6">
            <div>
              <label className="block text-white text-lg font-medium mb-3">
                Upload MTL File
              </label>
              <input
                type="file"
                accept=".mtl"
                onChange={handleMtlUpload}
                className="hidden"
                id="mtl-upload"
              />
              <label
                htmlFor="mtl-upload"
                className="flex items-center justify-center w-full p-8 border-2 border-dashed border-gray-600 rounded-lg cursor-pointer hover:border-blue-500 transition-colors"
              >
                <div className="text-center">
                  <Upload className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                  <p className="text-white">
                    {mtlFile ? mtlFile.name : "Click to select MTL file"}
                  </p>
                </div>
              </label>
            </div>

            <button
              onClick={handleMtlSubmit}
              disabled={!mtlFile || loading}
              className="w-full py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Processing...
                </>
              ) : (
                "Continue"
              )}
            </button>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-white text-lg font-medium mb-4">
                Upload Required Textures ({Object.keys(uploadedTextures).length}
                /{requiredTextures.length})
              </h2>
              <div className="space-y-4">
                {requiredTextures.map((textureName) => (
                  <div key={textureName} className="bg-gray-700 p-4 rounded-lg">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-white font-medium">
                        {textureName}
                      </span>
                      {uploadedTextures[textureName] && (
                        <CheckCircle className="w-5 h-5 text-green-500" />
                      )}
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const file = e.target.files[0];
                        if (file) handleTextureUpload(textureName, file);
                      }}
                      className="w-full text-sm text-gray-400 file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-medium file:bg-blue-600 file:text-white hover:file:bg-blue-700"
                    />
                  </div>
                ))}
              </div>
            </div>

            <button
              onClick={handleTexturesSubmit}
              disabled={!allTexturesUploaded || loading}
              className="w-full py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Loading Model...
                </>
              ) : (
                "Load 3D Model"
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function StepIndicator({ number, active, completed, label }) {
  return (
    <div className="flex flex-col items-center">
      <div
        className={`w-10 h-10 rounded-full flex items-center justify-center font-bold ${
          completed
            ? "bg-green-500 text-white"
            : active
            ? "bg-blue-600 text-white"
            : "bg-gray-600 text-gray-400"
        }`}
      >
        {completed ? <CheckCircle className="w-6 h-6" /> : number}
      </div>
      <span className="text-xs text-gray-400 mt-2">{label}</span>
    </div>
  );
}
