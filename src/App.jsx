import { useState } from "react";
import ModelUploader from "./components/ModelUploader";
import ModelViewer from "./components/ModelViewer";

function App() {
  const [modelData, setModelData] = useState(null);

  const handleModelLoaded = (data) => {
    setModelData(data);
  };

  const handleReset = () => {
    setModelData(null);
  };

  return (
    <div className="min-h-screen bg-gray-900">
      {!modelData ? (
        <div className="flex items-center justify-center min-h-screen">
          <ModelUploader onModelLoaded={handleModelLoaded} />
        </div>
      ) : (
        <ModelViewer modelData={modelData} onReset={handleReset} />
      )}
    </div>
  );
}

export default App;
