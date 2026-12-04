import {Map as MapIcon,Upload} from "lucide-react";
export function EmptyMap({master,status,busy,uploadLocation}:{master:boolean;status:string;busy:boolean;uploadLocation:(file:File)=>void}){
 return <div className="empty-map">
          <div className="empty-map-symbol">
            <MapIcon size={36} />
          </div>
          <h1>
            {status !== "online"
              ? "Подключаемся к игре…"
              : master
                  ? "Начните с картинки"
                  : "Мастер ещё не открыл сцену"}
          </h1>
          <p>
            {status === "online" &&
              (master
                  ? "Любое изображение станет местом вашей игры."
                  : "Назначенная карта появится здесь автоматически.")}
          </p>
          {master && status === "online" && (
            <label className="button primary upload-button">
              <Upload size={19} />
              Загрузить карту
              <input
                type="file"
                accept="image/*"
                disabled={busy}
                onChange={(e) =>
                  e.target.files?.[0] && uploadLocation(e.target.files[0])
                }
              />
            </label>;
}
