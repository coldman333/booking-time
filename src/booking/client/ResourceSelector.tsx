import React from 'react';

interface Resource {
  id: string | number;
  name: string;
}

interface ResourceSelectorProps {
  resources: Resource[];
  resourceId: string;
  onPickResource: (id: string) => void;
}

export const ResourceSelector: React.FC<ResourceSelectorProps> = ({ resources, resourceId, onPickResource }) => {
  const currentIndex = resources.findIndex(r => String(r.id) === resourceId);
  const currentResource = resources[currentIndex];

  if (!currentResource) return null;

  return (
    <div className="flex items-center gap-3 justify-center">
      {currentIndex > 0 ? (
        <button
          type="button"
          onClick={() => onPickResource(String(resources[currentIndex - 1].id))}
          className="p-2 hover:bg-gray-50 hover:cursor-pointer text-gray-600 transition-colors w-10"
        >
          &lt;
        </button>
      ) : (
        <div className="w-10"></div>
      )}

      <span className="text-lg font-bold text-gray-800">{currentResource.name}</span>

      {currentIndex < resources.length - 1 ? (
        <button
          type="button"
          onClick={() => onPickResource(String(resources[currentIndex + 1].id))}
          className="p-2  hover:bg-gray-50 hover:cursor-pointer  text-gray-600 transition-colors w-10"
        >
          &gt;
        </button>
      ) : (
        <div className="w-10"></div>
      )}
    </div>
  )
};
