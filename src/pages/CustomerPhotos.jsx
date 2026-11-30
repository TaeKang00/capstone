import React, { useEffect, useMemo, useRef, useState } from "react";
import { api, today } from "../api";
import { Button, ConfirmDialog, Field, Modal } from "../components/ui.jsx";
import { DateInput } from "../components/DateInput.jsx";
import { Icon } from "../components/Icon.jsx";

// Before / after treatment photos on the customer screen. Photos are shrunk in the browser
// (long side 1280px, JPEG) before upload so a phone picture stays small on the server.

const KIND = { before: "전", after: "후" };
const MAX_SIDE = 1280;
const TARGET_BYTES = 450 * 1024;
const dayLabel = (day) => `${Number(day.slice(5, 7))}월 ${Number(day.slice(8, 10))}일`;
const yearDay = (day, now) => (day.slice(0, 4) === now.slice(0, 4) ? dayLabel(day) : `${day.slice(0, 4)}년 ${dayLabel(day)}`);

/** Reads an image file and returns a JPEG data URL small enough to upload. */
async function shrink(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  let quality = 0.82;
  let dataUrl = canvas.toDataURL("image/jpeg", quality);
  // base64 is about 4/3 of the byte size
  while (dataUrl.length * 0.75 > TARGET_BYTES && quality > 0.4) {
    quality -= 0.12;
    dataUrl = canvas.toDataURL("image/jpeg", quality);
  }
  return dataUrl;
}

function AddDialog({ customer, onClose, onSaved }) {
  const [dataUrl, setDataUrl] = useState("");
  const [kind, setKind] = useState("after");
  const [takenOn, setTakenOn] = useState(today());
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef(null);
  const pick = async (file) => {
    setError("");
    if (!file) return;
    if (!/^image\//.test(file.type)) {
      setError("사진 파일만 올릴 수 있어요");
      return;
    }
    try {
      setDataUrl(await shrink(file));
    } catch {
      setError("사진을 읽지 못했어요. 다른 사진으로 시도해 주세요");
    }
  };
  const submit = async (e) => {
    e.preventDefault();
    if (busy || !dataUrl) return;
    setBusy(true);
    setError("");
    try {
      const result = await api(`/customers/${customer.id}/photos`, {
        method: "POST",
        body: { kind, takenOn, note, dataUrl },
      });
      onSaved(result.photos);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title="시술 사진 추가"
      dirty={!!dataUrl}
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            취소
          </Button>
          <Button type="submit" form="photo-add" variant="primary" busy={busy} disabled={!dataUrl}>
            사진 저장
          </Button>
        </>
      }
    >
      <form id="photo-add" className="cph-form" onSubmit={submit}>
        {error && (
          <div className="alert alert-danger" role="alert">
            {error}
          </div>
        )}
        <input
          ref={input}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          aria-label="사진 파일"
          onChange={(e) => pick(e.target.files?.[0])}
        />
        {dataUrl ? (
          <div className="cph-preview">
            <img src={dataUrl} alt="올릴 사진 미리 보기" />
            <Button variant="secondary" onClick={() => input.current?.click()} disabled={busy}>
              다른 사진 고르기
            </Button>
          </div>
        ) : (
          <button type="button" className="cph-drop" onClick={() => input.current?.click()}>
            <Icon name="plus" />
            <strong>사진 고르기</strong>
            <span className="small muted">휴대폰에서는 바로 찍을 수 있어요</span>
          </button>
        )}
        <div role="radiogroup" aria-label="시술 전후" className="cph-kinds">
          {Object.entries(KIND).map(([id, label]) => (
            <button key={id} type="button" role="radio" aria-checked={kind === id} className="chip" aria-pressed={kind === id} onClick={() => setKind(id)}>
              시술 {label}
            </button>
          ))}
        </div>
        <Field label="촬영한 날">
          <DateInput required value={takenOn} max={today()} onChange={(e) => setTakenOn(e.target.value)} />
        </Field>
        <Field label="메모 (선택)" help="예: 뿌리 염색 7호, 다음엔 한 톤 밝게">
          <input value={note} maxLength={100} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}

export default function CustomerPhotos({ customer, user, notify }) {
  const [photos, setPhotos] = useState(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [viewing, setViewing] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(false);
  const now = today();
  useEffect(() => {
    let live = true;
    setPhotos(null);
    setError("");
    api(`/customers/${customer.id}/photos`)
      .then((result) => live && setPhotos(result.photos))
      .catch((err) => live && setError(err.message));
    return () => {
      live = false;
    };
  }, [customer.id]);
  // One group per day, newest first; inside a day "before" comes before "after".
  const groups = useMemo(() => {
    const byDay = new Map();
    for (const photo of photos || []) {
      if (!byDay.has(photo.takenOn)) byDay.set(photo.takenOn, []);
      byDay.get(photo.takenOn).push(photo);
    }
    return [...byDay.entries()].map(([day, list]) => [
      day,
      list.sort((a, b) => Number(a.kind === "after") - Number(b.kind === "after") || a.createdAt.localeCompare(b.createdAt)),
    ]);
  }, [photos]);
  const canDelete = (photo) => photo.createdBy === user.id || ["owner", "manager"].includes(user.role);
  const remove = async () => {
    setBusy(true);
    try {
      // The server only accepts JSON bodies on changes, so send an empty one.
      const result = await api(`/photos/${removing.id}`, { method: "DELETE", body: {} });
      setPhotos(result.photos);
      setRemoving(null);
      setViewing(null);
      notify?.("사진을 지웠어요");
    } catch (err) {
      notify?.(err.message, "danger");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="panel cph" aria-labelledby="cph-title">
      <div className="cph-head">
        <h3 id="cph-title" className="ops-panel-title">
          시술 사진
        </h3>
        {!customer.archived && (
          <Button variant="secondary" onClick={() => setAdding(true)}>
            <Icon name="plus" size={20} />
            사진 추가
          </Button>
        )}
      </div>
      {error ? (
        <p className="small muted">{error}</p>
      ) : photos === null ? (
        <p className="small muted">사진을 불러오고 있어요</p>
      ) : groups.length === 0 ? (
        <p className="small muted">
          아직 사진이 없어요. 시술 전과 후를 찍어 두면 다음 방문 때 바로 비교할 수 있어요
        </p>
      ) : (
        <div className="cph-groups">
          {groups.map(([day, list]) => (
            <div key={day} className="cph-group">
              <span className="cph-day">{yearDay(day, now)}</span>
              <ul className="cph-grid">
                {list.map((photo) => (
                  <li key={photo.id}>
                    <button
                      type="button"
                      className="cph-thumb"
                      onClick={() => setViewing(photo)}
                      aria-label={`${yearDay(day, now)} 시술 ${KIND[photo.kind]} 사진 크게 보기${photo.note ? `, ${photo.note}` : ""}`}
                    >
                      <img src={`/api/photos/${photo.id}`} alt="" loading="lazy" />
                      <span className={`cph-kind cph-${photo.kind}`}>{KIND[photo.kind]}</span>
                    </button>
                    {photo.note && <span className="small muted cph-note">{photo.note}</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      {adding && (
        <AddDialog
          customer={customer}
          onClose={() => setAdding(false)}
          onSaved={(list) => {
            setPhotos(list);
            setAdding(false);
            notify?.("사진을 저장했어요");
          }}
        />
      )}
      {viewing && !removing && (
        <Modal
          title={`${yearDay(viewing.takenOn, now)} 시술 ${KIND[viewing.kind]}`}
          size="wide"
          onClose={() => setViewing(null)}
          footer={
            <>
              {canDelete(viewing) && (
                <Button variant="danger" onClick={() => setRemoving(viewing)}>
                  사진 지우기
                </Button>
              )}
              <Button variant="secondary" onClick={() => setViewing(null)}>
                닫기
              </Button>
            </>
          }
        >
          <div className="cph-view">
            <img src={`/api/photos/${viewing.id}`} alt={`${customer.name} 님 시술 ${KIND[viewing.kind]} 사진`} />
            <span className="small muted">
              {viewing.note ? `${viewing.note}, ` : ""}
              {viewing.createdByName} 올림
            </span>
          </div>
        </Modal>
      )}
      {removing && (
        <ConfirmDialog
          title="이 사진을 지울까요?"
          confirmLabel="지우기"
          variant="danger"
          busy={busy}
          onConfirm={remove}
          onClose={() => setRemoving(null)}
        >
          지운 사진은 되돌릴 수 없어요.
        </ConfirmDialog>
      )}
    </section>
  );
}
